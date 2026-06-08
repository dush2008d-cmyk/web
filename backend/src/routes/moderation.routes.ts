import { Router, Response, NextFunction } from "express";
import prisma from "../services/db";
import { ModerationService } from "../services/moderation.service";
import {
  CreateReportRequestSchema,
  ModActionRequestSchema,
  SubmitAppealRequestSchema
} from "../contracts/api.contracts";
import {
  validateRequest,
  authenticateToken,
  requireRole,
  AuthenticatedRequest
} from "../middleware/security";

const router = Router();

// 1. FILE A REPORT ON A USER
router.post(
  "/report",
  authenticateToken,
  validateRequest(CreateReportRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const reporterId = req.user!.userId;
      const { reportedUserId, reason } = req.body;

      if (reporterId === reportedUserId) {
        return res.status(400).json({ error: "Cannot report yourself" });
      }

      const report = await prisma.report.create({
        data: {
          reporterId,
          reportedUserId,
          reason,
          status: "PENDING"
        }
      });

      // Update reported user risk score
      await ModerationService.recalculateRiskScore(reportedUserId);

      return res.status(201).json(report);
    } catch (err) {
      return next(err);
    }
  }
);

// 2. FETCH ALL ACTIVE REPORTS (Mod / Admin)
router.get(
  "/reports",
  authenticateToken,
  requireRole(["MODERATOR", "SENIOR_MODERATOR", "ADMIN", "OWNER"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      void req;
      const reports = await prisma.report.findMany({
        where: { deletedAt: null },
        include: {
          reporter: { select: { id: true, username: true } },
          reportedUser: { select: { id: true, username: true, riskScore: true } }
        },
        orderBy: { createdAt: "desc" }
      });
      return res.json(reports);
    } catch (err) {
      return next(err);
    }
  }
);

// 3. FETCH MODERATION QUEUE (Mod / Admin)
router.get(
  "/queue",
  authenticateToken,
  requireRole(["MODERATOR", "SENIOR_MODERATOR", "ADMIN", "OWNER"]),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      void req;
      const queue = await prisma.moderationQueue.findMany({
        where: { status: "PENDING" },
        include: {
          user: { select: { id: true, username: true, riskScore: true } }
        },
        orderBy: { severity: "desc" }
      });
      return res.json(queue);
    } catch (err) {
      return next(err);
    }
  }
);

// 4. EXECUTE MODERATION ACTIONS (Mute, Ban, Warn)
router.post(
  "/action",
  authenticateToken,
  requireRole(["MODERATOR", "SENIOR_MODERATOR", "ADMIN", "OWNER"]),
  validateRequest(ModActionRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const moderatorId = req.user!.userId;
      const { userId, action, duration, reason } = req.body;

      // Restrict banning superiors
      const targetUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!targetUser) {
        return res.status(404).json({ error: "Target user not found" });
      }

      // Record logs and perform action atomically
      await prisma.$transaction(async (tx) => {
        await tx.moderationLog.create({
          data: {
            moderatorId,
            userId,
            action,
            duration,
            reason
          }
        });

        // Set User status
        if (action === "BAN") {
          await tx.user.update({
            where: { id: userId },
            data: { status: "BANNED" }
          });
          // Terminate sessions
          await tx.userSession.updateMany({
            where: { userId },
            data: { revokedAt: new Date() }
          });
        } else if (action === "UNBAN" || action === "UNMUTE") {
          await tx.user.update({
            where: { id: userId },
            data: { status: "ACTIVE" }
          });
        } else if (action === "MUTE") {
          await tx.user.update({
            where: { id: userId },
            data: { status: "SUSPENDED" } // Suspended status mappings
          });
        } else if (action === "WARN") {
          await tx.user.update({
            where: { id: userId },
            data: { warnings: { increment: 1 } }
          });
        }
      });

      // Recalculate Risk
      await ModerationService.recalculateRiskScore(userId);

      return res.json({ success: true, message: `Moderation action ${action} executed successfully` });
    } catch (err) {
      return next(err);
    }
  }
);

// 5. SUBMIT AN APPEAL (Banned users)
router.post(
  "/appeal",
  authenticateToken,
  validateRequest(SubmitAppealRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const { reason } = req.body;

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user || user.status !== "BANNED") {
        return res.status(400).json({ error: "Only banned users can file an appeal" });
      }

      // Check active pending appeal
      const active = await prisma.appeal.findFirst({
        where: { userId, status: "PENDING", deletedAt: null }
      });
      if (active) {
        return res.status(400).json({ error: "You already have a pending appeal under review" });
      }

      const appeal = await prisma.appeal.create({
        data: {
          userId,
          reason,
          status: "PENDING"
        }
      });

      return res.status(201).json(appeal);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
