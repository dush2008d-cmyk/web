import argon2 from "argon2";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import prisma from "./db";
import dotenv from "dotenv";

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret";
const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

export interface TokenPayload {
  userId: string;
  role: string;
  username: string;
}

export class AuthService {
  // 1. Password Hashing using Argon2id parameters
  static async hashPassword(password: string): Promise<string> {
    return await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 16384,
      timeCost: 2,
      parallelism: 1
    });
  }

  // 2. Verify Password against Argon2id hash
  static async verifyPassword(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  // Helper to hash IP and token for security
  private static sha256(data: string): string {
    return crypto.createHash("sha256").update(data).digest("hex");
  }

  // 3. Generate Access Token & Create Refresh Session
  static async createSession(
    userId: string,
    role: string,
    username: string,
    deviceFingerprint: string,
    ipAddress: string
  ): Promise<{ accessToken: string; refreshToken: string }> {
    // Generate JWT Access Token
    const accessToken = jwt.sign(
      { userId, role, username } as TokenPayload,
      JWT_SECRET,
      { expiresIn: ACCESS_TOKEN_EXPIRY }
    );

    // Generate Cryptographically Random Refresh Token
    const refreshToken = crypto.randomBytes(40).toString("hex");
    const refreshTokenHash = this.sha256(refreshToken);
    const ipHash = this.sha256(ipAddress);

    // Create session in DB
    await prisma.userSession.create({
      data: {
        userId,
        refreshTokenHash,
        deviceFingerprint,
        ipHash
      }
    });

    return { accessToken, refreshToken };
  }

  // 4. Refresh Token Rotation (RTR) & Security Reuse Detection
  static async rotateSession(
    refreshToken: string,
    deviceFingerprint: string,
    ipAddress: string
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenHash = this.sha256(refreshToken);
    const ipHash = this.sha256(ipAddress);

    // Find the session
    const session = await prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true }
    });

    if (!session) {
      throw new Error("Invalid session token");
    }

    // SECURITY CHECK: Re-use detection
    // If the token is already revoked or expired, revoke ALL user sessions (signs of compromise)
    const hasExpired = Date.now() - session.createdAt.getTime() > REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
    if (session.revokedAt || hasExpired) {
      await prisma.userSession.updateMany({
        where: { userId: session.userId },
        data: { revokedAt: new Date() }
      });
      
      // Log Security Event
      await prisma.securityEvent.create({
        data: {
          userId: session.userId,
          eventType: "JWT_REPLAY_ATTEMPT",
          details: `Replay attempt detected for device: ${deviceFingerprint}. Hashed IP: ${ipHash}`,
          ipHash,
          deviceFingerprint
        }
      });

      throw new Error("Token replay detected. All sessions revoked.");
    }

    // Terminate old session token (Revocation for rotation)
    await prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() }
    });

    // Create a new session (rotation)
    const nextSession = await this.createSession(
      session.user.id,
      session.user.role,
      session.user.username,
      deviceFingerprint,
      ipAddress
    );

    return nextSession;
  }

  // 5. Terminate Session (Logout)
  static async revokeSession(refreshToken: string): Promise<void> {
    const tokenHash = this.sha256(refreshToken);
    await prisma.userSession.updateMany({
      where: { refreshTokenHash: tokenHash },
      data: { revokedAt: new Date() }
    });
  }

  // 6. Admin Revoke Endpoint
  static async adminRevokeAllUserSessions(adminId: string, userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.userSession.updateMany({
        where: { userId },
        data: { revokedAt: new Date() }
      });

      await tx.adminLog.create({
        data: {
          adminId,
          action: "REVOKE_SESSION",
          targetId: userId,
          details: `All active sessions revoked for user: ${userId}`
        }
      });
    });
  }
}
