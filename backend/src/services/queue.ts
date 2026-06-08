import { Queue, Worker, Job, type ConnectionOptions } from "bullmq";
import { redisConnection } from "./redis";
import prisma from "./db";
import { NotificationType } from "@prisma/client";

// ============================================================================
// QUEUE INSTANTIATIONS
// ============================================================================

export const notificationQueue = new Queue("notification-queue", { connection: redisConnection as unknown as ConnectionOptions });
export const priceAlertQueue = new Queue("price-alert-queue", { connection: redisConnection as unknown as ConnectionOptions });
export const syncQueue = new Queue("sync-queue", { connection: redisConnection as unknown as ConnectionOptions });
export const moderationQueue = new Queue("moderation-queue", { connection: redisConnection as unknown as ConnectionOptions });

// References for Socket.io broadcasting (will be set when Socket.io initializes)
let ioInstance: any = null;
export function setIoInstance(io: any) {
  ioInstance = io;
}

export function getIoInstance() {
  return ioInstance;
}

// ============================================================================
// WORKERS IMPLEMENTATION
// ============================================================================

// 1. Notification Queue Worker
new Worker(
  "notification-queue",
  async (job: Job) => {
    const { userId, title, message, type } = job.data;
    
    // Save to Database
    const notification = await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        type: type as NotificationType,
        read: false
      }
    });

    // Broadcast in real-time via Socket.io
    if (ioInstance) {
      // Send notification payload
      ioInstance.to(`user:${userId}`).emit("notification", notification);
      
      // Send updated unread count
      const unreadCount = await prisma.notification.count({
        where: { userId, read: false }
      });
      ioInstance.to(`user:${userId}`).emit("unread_count", { count: unreadCount });
    }
  },
  { connection: redisConnection as unknown as ConnectionOptions }
);

// 2. Price Alert Worker
new Worker(
  "price-alert-queue",
  async (job: Job) => {
    const { itemId, newValue } = job.data;

    // Fetch active matching alerts
    const alerts = await prisma.priceAlert.findMany({
      where: {
        itemId,
        active: true
      }
    });

    for (const alert of alerts) {
      let isTriggered = false;
      if (alert.condition === "ABOVE" && newValue >= alert.targetValue) {
        isTriggered = true;
      } else if (alert.condition === "BELOW" && newValue <= alert.targetValue) {
        isTriggered = true;
      }

      if (isTriggered) {
        // Deactivate alert
        await prisma.priceAlert.update({
          where: { id: alert.id },
          data: { active: false }
        });

        const item = await prisma.item.findUnique({ where: { id: itemId } });
        const itemName = item?.name || "Item";

        // Queue notification
        await notificationQueue.add(`alert:${alert.id}`, {
          userId: alert.userId,
          title: "Price Alert Triggered! 📈",
          message: `The value of ${itemName} has crossed your threshold of ${alert.targetValue} 💎. Current value: ${newValue} 💎`,
          type: "PRICE_ALERT"
        });
      }
    }
  },
  { connection: redisConnection as unknown as ConnectionOptions }
);

// 3. Roblox Inventory Sync Worker
new Worker(
  "sync-queue",
  async (job: Job) => {
    const { userId, items } = job.data;

    await prisma.$transaction(async (tx) => {
      // Clear old inventory
      await tx.inventory.deleteMany({
        where: { userId }
      });

      // Insert new verified inventory items
      for (const invItem of items) {
        // Check if item exists in database catalog
        const exists = await tx.item.findUnique({
          where: { id: invItem.itemId }
        });
        
        if (!exists) continue;

        await tx.inventory.create({
          data: {
            userId,
            itemId: invItem.itemId,
            quantity: invItem.quantity,
            verified: true
          }
        });

        // Log the sync activity
        await tx.inventorySyncLog.create({
          data: {
            userId,
            itemId: invItem.itemId,
            previousAmount: 0, // Simplified for seed/mock comparison
            newAmount: invItem.quantity,
            source: "ROBLOX_GAME"
          }
        });
      }

      // Update User Sync Timestamp
      await tx.user.update({
        where: { id: userId },
        data: { lastInventorySync: new Date() }
      });
    });

    if (ioInstance) {
      ioInstance.to(`user:${userId}`).emit("inventory_synced", { timestamp: new Date() });
    }
  },
  { connection: redisConnection as unknown as ConnectionOptions }
);
