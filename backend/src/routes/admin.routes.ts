import { Router, Response, NextFunction } from "express";
import prisma from "../services/db";
import { authenticateToken, requireRole, AuthenticatedRequest } from "../middleware/security";
import { validateRequest } from "../middleware/security";
import { getIoInstance } from "../services/queue";
import {
  ItemCreateRequestSchema,
  ItemUpdateRequestSchema,
  BroadcastRequestSchema,
  RoleUpdateRequestSchema
} from "../contracts/api.contracts";

const router = Router();

router.get(
  "/analytics",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      void req;
      const activeListings = await prisma.listing.count({ where: { status: "ACTIVE" } });
      const completedTrades = await prisma.tradeSession.count({ where: { status: "COMPLETED" } });
      const totalUsers = await prisma.user.count({ where: { status: "ACTIVE" } });
      const bannedUsers = await prisma.user.count({ where: { status: "BANNED" } });
      const flaggedMsgs = await prisma.moderationQueue.count({ where: { status: "PENDING" } });

      return res.json({
        activeListings,
        completedTrades,
        totalUsers,
        flaggedMsgs,
        bannedUsers
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/announcements",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      void req;
      const announcements = await prisma.announcement.findMany({
        include: { author: { select: { id: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 50
      });
      return res.json(announcements);
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/items",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      void req;
      const items = await prisma.item.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });
      return res.json(items);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  "/items",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  validateRequest(ItemCreateRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await prisma.item.create({ data: req.body });
      return res.status(201).json(item);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  "/items/:id",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  validateRequest(ItemUpdateRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await prisma.item.update({
        where: { id: Number(req.params.id) },
        data: req.body
      });
      return res.json(item);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  "/items/:id",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await prisma.item.update({
        where: { id: Number(req.params.id) },
        data: { deletedAt: new Date() }
      });
      return res.json({ success: true, message: "Item removed successfully" });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  "/broadcast",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  validateRequest(BroadcastRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { title, content, type } = req.body;
      const announcement = await prisma.announcement.create({
        data: {
          title,
          content,
          type,
          authorId: req.user!.userId
        }
      });

      const io = getIoInstance();
      if (io) {
        io.emit("global_announcement", {
          title,
          content,
          type,
          timestamp: announcement.createdAt
        });
      }

      return res.json(announcement);
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  "/announcements/:id",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  validateRequest(BroadcastRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const announcement = await prisma.announcement.update({
        where: { id: req.params.id },
        data: {
          title: req.body.title,
          content: req.body.content,
          type: req.body.type
        }
      });
      return res.json(announcement);
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  "/announcements/:id",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await prisma.announcement.delete({ where: { id: req.params.id } });
      return res.json({ success: true, message: "Announcement deleted" });
    } catch (err) {
      return next(err);
    }
  }
);

router.put(
  "/users/:id/role",
  authenticateToken,
  requireRole(["OWNER", "ROLE"]),
  validateRequest(RoleUpdateRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (req.user?.userId === req.params.id && req.body.role !== "OWNER" && req.body.role !== "ROLE") {
        return res.status(403).json({ error: "Owners and ROLE users cannot demote themselves." });
      }

      if (req.body.role === "OWNER" || req.body.role === "ROLE") {
        const existingTopRoleUser = await prisma.user.findFirst({
          where: {
            role: req.body.role,
            id: { not: req.params.id }
          }
        });

        if (existingTopRoleUser) {
          return res.status(400).json({ error: `A ${req.body.role.toLowerCase()} already exists.` });
        }
      }

      const user = await prisma.user.update({
        where: { id: req.params.id },
        data: { role: req.body.role }
      });

      return res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        }
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/users",
  authenticateToken,
  requireRole(["OWNER", "ROLE"]),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const users = await prisma.user.findMany({
        select: {
          id: true,
          username: true,
          robloxUsername: true,
          role: true,
          status: true,
          createdAt: true
        },
        orderBy: { createdAt: "asc" },
        take: 100
      });

      return res.json({ success: true, users });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/security-events",
  authenticateToken,
  requireRole(["ADMIN", "OWNER", "ROLE"]),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const events = await prisma.securityEvent.findMany({
        include: { user: { select: { id: true, username: true } } },
        orderBy: { createdAt: "desc" },
        take: 50
      });
      return res.json(events);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
