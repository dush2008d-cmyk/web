import { Router, Request, Response, NextFunction } from "express";
import { InventoryService } from "../services/inventory.service";
import prisma from "../services/db";
import { InventorySyncRequestSchema } from "../contracts/api.contracts";
import { validateRequest, authenticateToken, AuthenticatedRequest } from "../middleware/security";

const router = Router();

// Roblox game server webhook to sync verified inventory items
router.post(
  "/inventory",
  validateRequest(InventorySyncRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, items, timestamp, signature } = req.body;

      // 1. Verify cryptographic HMAC signature
      const isVerified = InventoryService.verifySyncPayload(
        items,
        userId,
        timestamp,
        signature
      );

      if (!isVerified) {
        return res.status(403).json({ error: "Cryptographic signature validation failed" });
      }

      // 2. Dispatch sync to async queue worker
      await InventoryService.queueSyncJob(userId, items);

      return res.json({ success: true, message: "Inventory sync job queued successfully" });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/inventory",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const inventory = await prisma.inventory.findMany({
        where: { userId: req.user!.userId },
        include: { item: true }
      });

      const history = await prisma.inventorySyncLog.findMany({
        where: { userId: req.user!.userId },
        include: { item: true },
        orderBy: { syncedAt: "desc" },
        take: 20
      });

      return res.json({ inventory, history });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
