import express, { Request, Response, NextFunction } from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

// Services & Routes
import prisma from "./services/db";
import authRoutes from "./routes/auth.routes";
import tradeRoutes from "./routes/trade.routes";
import syncRoutes from "./routes/sync.routes";
import moderationRoutes from "./routes/moderation.routes";
import adminRoutes from "./routes/admin.routes";
import watchlistRoutes from "./routes/watchlist.routes";
import notificationRoutes from "./routes/notifications.routes";
import { setIoInstance } from "./services/queue";
import { ModerationService } from "./services/moderation.service";
import { TokenPayload } from "./services/auth.service";

// Middleware
import {
  helmetConfig,
  corsConfig
} from "./middleware/security";

dotenv.config();

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("FATAL: JWT_SECRET environment variable is not set. Server cannot start.");
}

const app = express();
const httpServer = createServer(app);

// 1. Initialise Socket.io
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Expose io instance to BullMQ workers
setIoInstance(io);

// 2. Global Express Security & Middlewares
app.use(helmetConfig);
app.use(corsConfig);
app.use(express.json());

// 3. Mount Routes
app.use("/api/auth", authRoutes);
app.use("/api/trade", tradeRoutes);
app.use("/api/sync", syncRoutes);
app.use("/api/moderation", moderationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/watchlist", watchlistRoutes);
app.use("/api/notifications", notificationRoutes);

// 4. Centralized Error Handler Middleware
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  void req;
  void next;
  console.error("Internal Server Error Details:", err);
  const status = err.status || 500;
  const message = err.message || "Internal Server Error";
  return res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === "development" && { stack: err.stack })
  });
});

// 5. Socket.io Middleware (Authenticate Sockets using JWT)
io.use((socket: Socket, next: (err?: Error) => void) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error("Socket authentication token required"));
  }

  jwt.verify(token, JWT_SECRET, (err: any, decoded: any) => {
    if (err) {
      return next(new Error("Invalid socket access token"));
    }
    socket.data.user = decoded as TokenPayload;
    next();
  });
});

// 6. Socket.io Connections Registry
io.on("connection", (socket: Socket) => {
  const user = socket.data.user as TokenPayload;
  console.log(`Socket client connected: ${user.username} (ID: ${user.userId})`);

  // Join user channel room to receive direct notifications (offer updates, alerts)
  socket.join(`user:${user.userId}`);

  // Join trade chat room
  socket.on("join_trade_chat", (offerId: string) => {
    socket.join(`trade:${offerId}`);
    console.log(`User ${user.username} joined trade chat: ${offerId}`);
  });

  // Handle trade room messaging (with active leetspeak/pattern checks)
  socket.on("send_trade_message", async (data: { offerId: string; message: string }) => {
    const { offerId, message } = data;

    // Filter content
    const modResult = ModerationService.checkText(message);

    if (modResult.isFlagged) {
      // Flagged! Warn socket client and queue for mod inspection
      socket.emit("message_blocked", {
        error: "Message blocked: Prohibited content (phone numbers, external links, social tags or payment handles are forbidden)."
      });

      // Insert flagged item into Moderation Queue
      await ModerationService.queueFlaggedContent(
        user.userId,
        message,
        modResult.reason || "Prohibited pattern matched",
        2 // Severity
      );

      // Log security warn
      await prisma.securityEvent.create({
        data: {
          userId: user.userId,
          eventType: "CHAT_FLAGGED",
          details: `Blocked msg: "${message}". Reason: ${modResult.reason}`,
          ipHash: "", // Sockets don't always track raw IP easily here
          deviceFingerprint: "SOCKET_CONN"
        }
      });

      return;
    }

    // Message is clean, broadcast to trade room members
    io.to(`trade:${offerId}`).emit("receive_trade_message", {
      from: user.userId,
      username: user.username,
      text: message,
      time: "Just now"
    });
  });

  socket.on("disconnect", () => {
    console.log(`Socket client disconnected: ${user.username}`);
  });
});

// 7. Start Listening
httpServer.listen(PORT, () => {
  console.log(`SoulRend TradeHub backend running on http://localhost:${PORT}`);
});
