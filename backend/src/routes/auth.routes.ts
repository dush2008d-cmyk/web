import crypto from "crypto";
import { Router, Request, Response, NextFunction } from "express";
import { AuthService } from "../services/auth.service";
import prisma from "../services/db";
import {
  RegisterRequestSchema,
  LoginRequestSchema
} from "../contracts/api.contracts";
import {
  validateRequest,
  authRateLimiter,
  authenticateToken,
  requireRole,
  AuthenticatedRequest
} from "../middleware/security";

const router = Router();

// Helper to extract cookie values manually
function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp("(^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[2]) : null;
}

// 1. USER REGISTER
router.post(
  "/register",
  authRateLimiter,
  validateRequest(RegisterRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { username, password, robloxUsername, avatar } = req.body;

      // Check duplicate username or Roblox username
      const [existingUser, existingRoblox] = await Promise.all([
        prisma.user.findUnique({ where: { username } }),
        prisma.user.findUnique({ where: { robloxUsername } })
      ]);

      if (existingUser) {
        return res.status(400).json({ error: "Username is already taken" });
      }
      if (existingRoblox) {
        return res.status(400).json({ error: "Roblox username is already taken" });
      }

      const passwordHash = await AuthService.hashPassword(password);
      const userCount = await prisma.user.count();
      const role = userCount === 0 ? "OWNER" : "MEMBER";

      const user = await prisma.user.create({
        data: {
          username,
          robloxUsername,
          passwordHash,
          avatar: avatar || "👤",
          rep: 0.0,
          trades: 0,
          trust: 100,
          tradesCompleted: 0,
          tradesCancelled: 0,
          successfulTrades: 0,
          failedTrades: 0,
          listingsCreated: 0,
          reportsFiled: 0,
          warnings: 0,
          inventoryValue: 0,
          role,
          status: "ACTIVE"
        }
      });

      // Initialize Risk Score
      await prisma.userRiskScore.create({
        data: { userId: user.id, score: 0 }
      });

      return res.status(201).json({
        id: user.id,
        username: user.username,
        robloxUsername: user.robloxUsername,
        role: user.role,
        status: user.status
      });
    } catch (err) {
      return next(err);
    }
  }
);

// 2. USER LOGIN
router.post(
  "/login",
  authRateLimiter,
  validateRequest(LoginRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { username, password, deviceFingerprint } = req.body;
      const ip = req.ip || "127.0.0.1";

      const user = await prisma.user.findUnique({
        where: { username },
        include: { riskScore: true }
      });

      if (!user || user.deletedAt) {
        return res.status(401).json({ error: "Invalid username or password" });
      }

      if (user.status === "BANNED") {
        return res.status(403).json({ error: "Your account is permanently banned." });
      }

      const validPassword = await AuthService.verifyPassword(user.passwordHash, password);
      if (!validPassword) {
        // Log suspicious attempts
        const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
        await prisma.securityEvent.create({
          data: {
            userId: user.id,
            eventType: "FAILED_LOGIN_ATTEMPT",
            details: `Failed password attempt for user: ${username}`,
            ipHash,
            deviceFingerprint
          }
        });

        return res.status(401).json({ error: "Invalid username or password" });
      }

      // Generate session tokens
      const { accessToken, refreshToken } = await AuthService.createSession(
        user.id,
        user.role,
        user.username,
        deviceFingerprint,
        ip
      );

      // Set Refresh Token as HTTP-Only Cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      // Send Response (Access Token)
      return res.json({
        accessToken,
        user: {
          id: user.id,
          username: user.username,
          robloxUsername: user.robloxUsername,
          role: user.role,
          avatar: user.avatar,
          rep: user.rep,
          trades: user.trades,
          trust: user.trust,
          lastInventorySync: user.lastInventorySync,
          createdAt: user.createdAt
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

// 3. REFRESH TOKEN ROTATION (RTR)
router.post("/refresh", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const refreshToken = getCookie(req, "refreshToken");
    const fingerprint = req.body.deviceFingerprint;
    const ip = req.ip || "127.0.0.1";

    if (!refreshToken || !fingerprint) {
      return res.status(401).json({ error: "Refresh token and fingerprint are required" });
    }

    try {
      const { accessToken, refreshToken: newRefreshToken } = await AuthService.rotateSession(
        refreshToken,
        fingerprint,
        ip
      );

      // Set new rotated refresh token cookie
      res.cookie("refreshToken", newRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      return res.json({ accessToken });
    } catch (err: any) {
      // Clear cookie on compromise / failure
      res.clearCookie("refreshToken");
      return res.status(401).json({ error: err.message || "Invalid or expired session" });
    }
  } catch (err) {
    return next(err);
  }
});

// 4. USER LOGOUT
router.post("/logout", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const refreshToken = getCookie(req, "refreshToken");
    if (refreshToken) {
      await AuthService.revokeSession(refreshToken);
    }
    return res.clearCookie("refreshToken").json({ success: true, message: "Logged out successfully" });
  } catch (err) {
    return next(err);
  }
});

// 5. ADMIN SESSION REVOCATION
router.post(
  "/admin/revoke-sessions",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.body;
      const adminId = req.user!.userId;

      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }

      await AuthService.adminRevokeAllUserSessions(adminId, userId);
      return res.json({ success: true, message: `All sessions revoked for user: ${userId}` });
    } catch (err) {
      return next(err);
    }
  }
);

// 6. GET CURRENT PROFILE (TOKEN VERIFIED)
router.get(
  "/me",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user!.userId },
        select: {
          id: true,
          username: true,
          robloxUsername: true,
          role: true,
          avatar: true,
          rep: true,
          trades: true,
          trust: true,
          status: true,
          lastInventorySync: true,
          createdAt: true,
          deletedAt: true,
          riskScore: { select: { score: true } }
        }
      });

      if (!user || user.deletedAt) {
        return res.status(404).json({ error: "User not found" });
      }

      return res.json(user);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  "/me",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { robloxUsername, avatar } = req.body;
      const userId = req.user!.userId;

      if (!robloxUsername && !avatar) {
        return res.status(400).json({ error: "No profile changes provided" });
      }

      if (robloxUsername) {
        const existing = await prisma.user.findUnique({ where: { robloxUsername } });
        if (existing && existing.id !== userId) {
          return res.status(400).json({ error: "Roblox username is already taken" });
        }
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          ...(robloxUsername ? { robloxUsername } : {}),
          ...(avatar ? { avatar } : {})
        },
        select: {
          id: true,
          username: true,
          robloxUsername: true,
          role: true,
          avatar: true,
          rep: true,
          trades: true,
          trust: true,
          status: true,
          lastInventorySync: true,
          createdAt: true,
          riskScore: { select: { score: true } }
        }
      });

      return res.json(updated);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
