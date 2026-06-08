import { Router, Response, NextFunction } from "express";
import prisma from "../services/db";
import { WatchlistRequestSchema } from "../contracts/api.contracts";
import { validateRequest, authenticateToken, AuthenticatedRequest } from "../middleware/security";

const router = Router();

router.get(
  "/",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const watchlist = await prisma.watchlist.findMany({
        where: { userId: req.user!.userId },
        include: { item: true },
        orderBy: { createdAt: "desc" }
      });

      return res.json(watchlist);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  "/",
  authenticateToken,
  validateRequest(WatchlistRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { itemId } = req.body;
      const userId = req.user!.userId;

      const item = await prisma.item.findUnique({ where: { id: itemId } });
      if (!item || item.deletedAt) {
        return res.status(404).json({ error: "Item not found" });
      }

      const existing = await prisma.watchlist.findUnique({
        where: { userId_itemId: { userId, itemId } }
      });
      if (existing) {
        return res.status(400).json({ error: "Item already in watchlist" });
      }

      const watchlistItem = await prisma.watchlist.create({
        data: { userId, itemId },
        include: { item: true }
      });

      return res.status(201).json(watchlistItem);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  "/:itemId",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const itemId = Number(req.params.itemId);
      if (Number.isNaN(itemId)) {
        return res.status(400).json({ error: "Invalid item ID" });
      }

      await prisma.watchlist.deleteMany({
        where: {
          userId: req.user!.userId,
          itemId
        }
      });

      return res.json({ success: true, message: "Item removed from watchlist" });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
