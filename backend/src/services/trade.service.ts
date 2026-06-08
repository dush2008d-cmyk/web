import { Listing, Offer, TradeSession } from "@prisma/client";
import prisma from "./db";
import crypto from "crypto";
import { notificationQueue } from "./queue";

export class TradeService {
  
  // 1. Create a listing (with verified inventory check)
  static async createListing(
    sellerId: string,
    itemId: number,
    wantItems: number[],
    minValue: number,
    negotiable: boolean
  ): Promise<Listing> {
    return await prisma.$transaction(async (tx) => {
      // Check verified ownership
      const inv = await tx.inventory.findUnique({
        where: { userId_itemId: { userId: sellerId, itemId } }
      });

      if (!inv || inv.quantity < 1 || !inv.verified) {
        throw new Error("You do not own a verified copy of this item");
      }

      const listing = await tx.listing.create({
        data: {
          sellerId,
          itemId,
          wantItems,
          minValue,
          negotiable,
          status: "ACTIVE"
        }
      });

      await tx.user.update({ where: { id: sellerId }, data: { listingsCreated: { increment: 1 } } });
      return listing;
    });
  }

  // 2. Send an Offer (verifying sender inventory ownership)
  static async sendOffer(
    senderId: string,
    listingId: string,
    senderItems: number[],
    senderGems: number,
    receiverItems: number[],
    receiverGems: number
  ): Promise<Offer> {
    return await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.findUnique({
        where: { id: listingId }
      });

      if (!listing || listing.status !== "ACTIVE" || listing.deletedAt) {
        throw new Error("Listing is no longer active");
      }

      // Prevent offering to self
      if (listing.sellerId === senderId) {
        throw new Error("Cannot offer on your own listing");
      }

      // Verify sender owns all offered items
      for (const itemId of senderItems) {
        const inv = await tx.inventory.findUnique({
          where: { userId_itemId: { userId: senderId, itemId } }
        });
        if (!inv || inv.quantity < 1 || !inv.verified) {
          throw new Error(`You do not own verified item ID: ${itemId}`);
        }
      }

      const offer = await tx.offer.create({
        data: {
          listingId,
          senderId,
          receiverId: listing.sellerId,
          senderItems,
          senderGems,
          receiverItems,
          receiverGems,
          status: "PENDING"
        }
      });

      // Queue alert notification for listing owner
      await notificationQueue.add(`offer:${offer.id}`, {
        userId: listing.sellerId,
        title: "New Trade Offer! 🤝",
        message: "You have received a new trade offer on your listing.",
        type: "OFFER_RECEIVED"
      });

      return offer;
    });
  }

  // 3. Accept Offer (Atomic Swaps inside prisma.$transaction)
  static async acceptOffer(receiverId: string, offerId: string): Promise<TradeSession> {
    return await prisma.$transaction(async (tx) => {
      const offer = await tx.offer.findUnique({
        where: { id: offerId },
        include: { listing: true }
      });

      if (!offer || offer.status !== "PENDING" || offer.deletedAt) {
        throw new Error("Offer is not pending or has been removed");
      }

      if (offer.receiverId !== receiverId) {
        throw new Error("Unauthorized to accept this offer");
      }

      const senderId = offer.senderId;

      const senderItems = offer.senderItems as number[];
      const receiverItems = offer.receiverItems as number[];

      // Validate and lock Sender's inventory
      for (const itemId of senderItems) {
        const inv = await tx.inventory.findUnique({
          where: { userId_itemId: { userId: senderId, itemId } }
        });
        if (!inv || inv.quantity < 1 || !inv.verified) {
          throw new Error("Sender no longer owns a verified copy of all offered items");
        }
      }

      // Validate and lock Receiver's inventory
      for (const itemId of receiverItems) {
        const inv = await tx.inventory.findUnique({
          where: { userId_itemId: { userId: receiverId, itemId } }
        });
        if (!inv || inv.quantity < 1 || !inv.verified) {
          throw new Error("You no longer own a verified copy of all requested items");
        }
      }

      // --- EXECUTE SWAP ---
      // Transfer Sender items to Receiver
      for (const itemId of senderItems) {
        // Decrease sender quantity
        const senderInv = await tx.inventory.findUniqueOrThrow({
          where: { userId_itemId: { userId: senderId, itemId } }
        });
        if (senderInv.quantity > 1) {
          await tx.inventory.update({
            where: { id: senderInv.id },
            data: { quantity: senderInv.quantity - 1 }
          });
        } else {
          await tx.inventory.delete({ where: { id: senderInv.id } });
        }

        // Increase receiver quantity
        await tx.inventory.upsert({
          where: { userId_itemId: { userId: receiverId, itemId } },
          update: { quantity: { increment: 1 }, verified: true },
          create: { userId: receiverId, itemId, quantity: 1, verified: true }
        });
      }

      // Transfer Receiver items to Sender
      for (const itemId of receiverItems) {
        // Decrease receiver quantity
        const receiverInv = await tx.inventory.findUniqueOrThrow({
          where: { userId_itemId: { userId: receiverId, itemId } }
        });
        if (receiverInv.quantity > 1) {
          await tx.inventory.update({
            where: { id: receiverInv.id },
            data: { quantity: receiverInv.quantity - 1 }
          });
        } else {
          await tx.inventory.delete({ where: { id: receiverInv.id } });
        }

        // Increase sender quantity
        await tx.inventory.upsert({
          where: { userId_itemId: { userId: senderId, itemId } },
          update: { quantity: { increment: 1 }, verified: true },
          create: { userId: senderId, itemId, quantity: 1, verified: true }
        });
      }

      // Update offer status
      await tx.offer.update({
        where: { id: offerId },
        data: { status: "ACCEPTED" }
      });

      // Update listing status
      await tx.listing.update({
        where: { id: offer.listingId },
        data: { status: "COMPLETED" }
      });

      // Increment completed trade counters
      await tx.user.update({ where: { id: senderId }, data: {
        trades: { increment: 1 },
        tradesCompleted: { increment: 1 },
        successfulTrades: { increment: 1 }
      }});
      await tx.user.update({ where: { id: receiverId }, data: {
        trades: { increment: 1 },
        tradesCompleted: { increment: 1 },
        successfulTrades: { increment: 1 }
      }});

      // Generate cryptographically secure keys
      const tradeToken = crypto.randomBytes(32).toString("hex");
      const sessionSecret = crypto.randomBytes(32).toString("hex");
      const tradeCode = "SR-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      const serverCode = crypto.randomBytes(6).toString("hex").toUpperCase();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

      // Create secure trade session record
      const session = await tx.tradeSession.create({
        data: {
          offerId,
          userAId: senderId,
          userBId: receiverId,
          tradeToken,
          sessionSecret,
          tradeCode,
          serverCode,
          expiresAt,
          status: "ACTIVE"
        }
      });

      // Log trade audit steps
      await tx.tradeAudit.create({
        data: {
          tradeId: session.id,
          action: "ITEMS_TRANSFERRED",
          performedBy: "SYSTEM"
        }
      });

      // Send real-time notifications to both traders
      await notificationQueue.add(`acceptA:${offer.id}`, {
        userId: senderId,
        title: "Trade Offer Accepted! 🎉",
        message: `Your trade offer was accepted. In-game trade code: ${tradeCode}`,
        type: "OFFER_ACCEPTED"
      });

      await notificationQueue.add(`acceptB:${offer.id}`, {
        userId: receiverId,
        title: "Trade Session Created! 🎮",
        message: `Trade accepted. Join Zone 3 in Roblox using code: ${tradeCode}`,
        type: "OFFER_ACCEPTED"
      });

      return session;
    });
  }

  // 4. Decline Offer (Soft Delete support)
  static async declineOffer(userId: string, offerId: string): Promise<Offer> {
    return await prisma.$transaction(async (tx) => {
      const offer = await tx.offer.findUnique({
        where: { id: offerId }
      });

      if (!offer || offer.status !== "PENDING") {
        throw new Error("Offer is not active");
      }

      if (offer.receiverId !== userId && offer.senderId !== userId) {
        throw new Error("Unauthorized");
      }

      const updatedOffer = await tx.offer.update({
        where: { id: offerId },
        data: { status: "DECLINED", deletedAt: new Date() }
      });

      // Increment failure counters for sender
      await tx.user.update({ where: { id: offer.senderId }, data: {
        tradesCancelled: { increment: 1 },
        failedTrades: { increment: 1 }
      }});

      // Notify sender
      if (offer.receiverId === userId) {
        await notificationQueue.add(`decline:${offer.id}`, {
          userId: offer.senderId,
          title: "Offer Declined ✕",
          message: "Your trade offer was declined by the listing owner.",
          type: "OFFER_REJECTED"
        });
      }

      return updatedOffer;
    });
  }

  // 5. Counter Offer
  static async counterOffer(
    senderId: string,
    offerId: string,
    senderItems: number[],
    senderGems: number,
    receiverItems: number[],
    receiverGems: number
  ): Promise<Offer> {
    return await prisma.$transaction(async (tx) => {
      const oldOffer = await tx.offer.findUnique({
        where: { id: offerId }
      });

      if (!oldOffer || oldOffer.status !== "PENDING") {
        throw new Error("Original offer is no longer valid");
      }

      // Mark old offer as countered
      await tx.offer.update({
        where: { id: offerId },
        data: { status: "COUNTERED" }
      });

      // Create new offer
      const newOffer = await tx.offer.create({
        data: {
          listingId: oldOffer.listingId,
          senderId,
          receiverId: oldOffer.senderId === senderId ? oldOffer.receiverId : oldOffer.senderId,
          senderItems,
          senderGems,
          receiverItems,
          receiverGems,
          status: "PENDING"
        }
      });

      await notificationQueue.add(`counter:${newOffer.id}`, {
        userId: newOffer.receiverId,
        title: "Counter Offer Received! 🤝",
        message: "You have received a counter trade offer.",
        type: "COUNTER_OFFER"
      });

      return newOffer;
    });
  }
}
