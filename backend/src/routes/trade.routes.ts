import { Router, Request, Response, NextFunction } from "express";
import { TradeService } from "../services/trade.service";
import prisma from "../services/db";
import {
  CreateListingRequestSchema,
  SendOfferRequestSchema,
  CounterOfferRequestSchema,
  ReviewRequestSchema
} from "../contracts/api.contracts";
import {
  validateRequest,
  authenticateToken,
  apiRateLimiter,
  AuthenticatedRequest
} from "../middleware/security";

const router = Router();

// Apply general API rate limiter to all trade routes
router.use(apiRateLimiter);

// 1. GET ALL ITEMS DATABASE
router.get("/items", async (req: Request, res: Response, next: NextFunction) => {
  try {
    void req;
    const items = await prisma.item.findMany({
      where: { deletedAt: null }
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

// PUBLIC STATS (homepage)
router.get("/stats", async (req: Request, res: Response, next: NextFunction) => {
  try {
    void req;
    const [activeListings, completedTrades, totalItems, totalUsers] = await Promise.all([
      prisma.listing.count({ where: { status: "ACTIVE", deletedAt: null } }),
      prisma.tradeSession.count({ where: { status: "COMPLETED" } }),
      prisma.item.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { status: "ACTIVE" } })
    ]);
    return res.json({ activeListings, completedTrades, totalItems, totalUsers });
  } catch (err) {
    return next(err);
  }
});

// RECENT COMPLETED TRADES (live ticker)
router.get("/recent-trades", async (req: Request, res: Response, next: NextFunction) => {
  try {
    void req;
    const sessions = await prisma.tradeSession.findMany({
      where: { status: "COMPLETED" },
      include: {
        userA: { select: { id: true, username: true } },
        userB: { select: { id: true, username: true } },
        offer: {
          include: {
            listing: { include: { item: true } }
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 20
    });
    return res.json(sessions);
  } catch (err) {
    return next(err);
  }
});

// 2. CREATE A NEW LISTING
router.post(
  "/listings",
  authenticateToken,
  validateRequest(CreateListingRequestSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sellerId = req.user!.userId;
      const { itemId, wantItems, minValue, negotiable } = req.body;

      const listing = await TradeService.createListing(
        sellerId,
        itemId,
        wantItems,
        minValue,
        negotiable
      );

      return res.status(201).json(listing);
    } catch (err: any) {
      return res.status(400).json({ error: err.message || "Failed to create listing" });
    }
  }
);

// 3. GET ALL ACTIVE LISTINGS
router.get("/listings", async (req: Request, res: Response, next: NextFunction) => {
  try {
    void req;
    const listings = await prisma.listing.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null
      },
      include: {
        seller: {
          select: { id: true, username: true, robloxUsername: true, rep: true, avatar: true }
        },
        item: true
      },
      orderBy: { createdAt: "desc" }
    });
    res.json(listings);
  } catch (err) {
    next(err);
  }
});

// 4. REMOVE A LISTING (Soft Delete)
router.delete(
  "/listings/:id",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const listingId = req.params.id;

      const listing = await prisma.listing.findUnique({
        where: { id: listingId }
      });

      if (!listing || listing.deletedAt) {
        return res.status(404).json({ error: "Listing not found" });
      }

      if (listing.sellerId !== userId && req.user!.role !== "ADMIN" && req.user!.role !== "OWNER" && req.user!.role !== "ROLE") {
        return res.status(403).json({ error: "Unauthorized to delete this listing" });
      }

      // Execute soft delete
      await prisma.listing.update({
        where: { id: listingId },
        data: {
          deletedAt: new Date(),
          status: "CANCELLED"
        }
      });

      return res.json({ success: true, message: "Listing deleted successfully" });
    } catch (err) {
      return next(err);
    }
  }
);

// 5. SEND TRADE OFFER
router.post(
  "/offers",
  authenticateToken,
  validateRequest(SendOfferRequestSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const senderId = req.user!.userId;
      const { listingId, senderItems, senderGems, receiverItems, receiverGems } = req.body;

      const offer = await TradeService.sendOffer(
        senderId,
        listingId,
        senderItems,
        senderGems,
        receiverItems,
        receiverGems
      );

      return res.status(201).json(offer);
    } catch (err: any) {
      return res.status(400).json({ error: err.message || "Failed to submit offer" });
    }
  }
);

// 6. ACCEPT TRADE OFFER
router.post(
  "/offers/accept",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const receiverId = req.user!.userId;
      const { offerId } = req.body;

      if (!offerId) {
        return res.status(400).json({ error: "Offer ID is required" });
      }

      const session = await TradeService.acceptOffer(receiverId, offerId);
      return res.json({
        success: true,
        message: "Offer accepted! Trade session generated.",
        tradeSession: {
          id: session.id,
          tradeCode: session.tradeCode,
          location: session.location,
          expiresAt: session.expiresAt
        }
      });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || "Failed to accept offer" });
    }
  }
);

// 7. DECLINE TRADE OFFER
router.post(
  "/offers/decline",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user!.userId;
      const { offerId } = req.body;

      if (!offerId) {
        return res.status(400).json({ error: "Offer ID is required" });
      }

      await TradeService.declineOffer(userId, offerId);
      return res.json({ success: true, message: "Offer declined successfully" });
    } catch (err: any) {
      return res.status(400).json({ error: err.message || "Failed to decline offer" });
    }
  }
);

// 8. COUNTER TRADE OFFER
router.post(
  "/offers/counter",
  authenticateToken,
  validateRequest(CounterOfferRequestSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const senderId = req.user!.userId;
      const { offerId, senderItems, senderGems, receiverItems, receiverGems } = req.body;

      const offer = await TradeService.counterOffer(
        senderId,
        offerId,
        senderItems,
        senderGems,
        receiverItems,
        receiverGems
      );

      return res.status(201).json(offer);
    } catch (err: any) {
      return res.status(400).json({ error: err.message || "Failed to send counter offer" });
    }
  }
);

// 9. GET USER OFFERS (SENT & RECEIVED)
router.get(
  "/offers/my-offers",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;

      const sent = await prisma.offer.findMany({
        where: { senderId: userId, deletedAt: null },
        include: {
          receiver: { select: { id: true, username: true, robloxUsername: true, rep: true, avatar: true } },
          listing: { include: { item: true, seller: { select: { id: true, username: true, robloxUsername: true, avatar: true } } } }
        }
      });

      const received = await prisma.offer.findMany({
        where: { receiverId: userId, deletedAt: null },
        include: {
          sender: { select: { id: true, username: true, robloxUsername: true, rep: true, avatar: true } },
          listing: { include: { item: true, seller: { select: { id: true, username: true, robloxUsername: true, avatar: true } } } }
        }
      });

      return res.json({ sent, received });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  "/sessions",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const sessions = await prisma.tradeSession.findMany({
        where: {
          OR: [{ userAId: userId }, { userBId: userId }]
        },
        include: {
          userA: { select: { id: true, username: true } },
          userB: { select: { id: true, username: true } },
          offer: {
            include: {
              listing: { include: { item: true } },
              sender: { select: { id: true, username: true } },
              receiver: { select: { id: true, username: true } }
            }
          }
        },
        orderBy: { expiresAt: "asc" }
      });

      return res.json(sessions);
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  "/review",
  authenticateToken,
  validateRequest(ReviewRequestSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const reviewerId = req.user!.userId;
      const { userId, rating, text } = req.body;

      if (reviewerId === userId) {
        return res.status(400).json({ error: "Cannot review yourself" });
      }

      const existing = await prisma.reputation.findUnique({
        where: { userId_reviewerId: { userId, reviewerId } }
      });
      if (existing) {
        return res.status(400).json({ error: "You have already reviewed this user" });
      }

      await prisma.reputation.create({
        data: { userId, reviewerId, rating, text }
      });

      const aggregate = await prisma.reputation.aggregate({
        _avg: { rating: true },
        where: { userId }
      });

      const rep = Number((aggregate._avg?.rating ?? 5).toFixed(2));
      await prisma.user.update({ where: { id: userId }, data: { rep } });

      return res.json({ success: true, rep });
    } catch (err) {
      return next(err);
    }
  }
);

// 10. GET TRADE SESSION INSTRUCTIONS
router.get(
  "/sessions/:id",
  authenticateToken,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const sessionId = req.params.id;

      const session = await prisma.tradeSession.findUnique({
        where: { id: sessionId },
        include: {
          userA: { select: { id: true, username: true } },
          userB: { select: { id: true, username: true } }
        }
      });

      if (!session || session.deletedAt) {
        return res.status(404).json({ error: "Session not found" });
      }

      // Restrict visibility only to traders
      if (session.userAId !== userId && session.userBId !== userId) {
        return res.status(403).json({ error: "Unauthorized access to trade session" });
      }

      return res.json(session);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
