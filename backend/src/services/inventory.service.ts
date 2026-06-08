import crypto from "crypto";
import prisma from "./db";
import { syncQueue } from "./queue";
import dotenv from "dotenv";

dotenv.config();

const ROBLOX_SYNC_SECRET = process.env.ROBLOX_SYNC_SECRET || "roblox_shared_game_hmac_secret_key";
const REPLAY_WINDOW_MS = 5 * 60 * 1000; // 5-minute replay window

export class InventoryService {
  
  // 1. Verify Roblox payload signature & timestamp to block fraud
  static verifySyncPayload(
    items: { itemId: number; quantity: number }[],
    userId: string,
    timestamp: number,
    signature: string
  ): boolean {
    // Check for replay attacks
    const now = Date.now();
    if (Math.abs(now - timestamp) > REPLAY_WINDOW_MS) {
      console.warn(`Roblox sync rejected: Replay attack detected. Timestamp delta: ${now - timestamp}ms`);
      return false;
    }

    // Calculate expected HMAC SHA-256 signature
    const hmac = crypto.createHmac("sha256", ROBLOX_SYNC_SECRET);
    const dataString = JSON.stringify({ userId, items, timestamp });
    const calculatedSignature = hmac.update(dataString).digest("hex");

    return crypto.timingSafeEqual(
      Buffer.from(calculatedSignature, "hex"),
      Buffer.from(signature, "hex")
    );
  }

  // 2. Dispatch inventory sync job to BullMQ queue worker
  static async queueSyncJob(
    userId: string,
    items: { itemId: number; quantity: number }[]
  ): Promise<void> {
    await syncQueue.add(`sync:${userId}:${Date.now()}`, {
      userId,
      items
    });
  }

  // 3. Check if user actually owns the items they are offering
  static async verifyItemOwnership(userId: string, itemIds: number[]): Promise<boolean> {
    for (const itemId of itemIds) {
      const inv = await prisma.inventory.findFirst({
        where: {
          userId,
          itemId,
          quantity: { gte: 1 },
          verified: true // Must be verified
        }
      });
      if (!inv) return false;
    }
    return true;
  }
}
