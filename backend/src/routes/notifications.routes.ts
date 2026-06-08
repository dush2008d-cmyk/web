import { Router, Response, NextFunction } from "express";
import prisma from "../services/db";
import { authenticateToken, AuthenticatedRequest } from "../middleware/security";

const router = Router();

router.get(
  "/",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const notifications = await prisma.notification.findMany({
        where: { userId: req.user!.userId },
        orderBy: { createdAt: "desc" },
        take: 50
      });
      return res.json(notifications);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  "/:id/read",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const notification = await prisma.notification.updateMany({
        where: { id: req.params.id, userId: req.user!.userId },
        data: { read: true }
      });

      if (notification.count === 0) {
        return res.status(404).json({ error: "Notification not found" });
      }

      return res.json({ success: true, message: "Notification marked as read" });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/unread-count",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const count = await prisma.notification.count({
        where: { userId: req.user!.userId, read: false }
      });
      return res.json({ unreadCount: count });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
