import request from "supertest";
import { Server } from "http";
import express from "express";
import { createServer } from "http";
import prisma from "../src/services/db";
import authRoutes from "../src/routes/auth.routes";
import tradeRoutes from "../src/routes/trade.routes";
import syncRoutes from "../src/routes/sync.routes";
import moderationRoutes from "../src/routes/moderation.routes";
import { helmetConfig, corsConfig } from "../src/middleware/security";
import { ModerationService } from "../src/services/moderation.service";

let app: express.Express;
let server: Server;

beforeAll((done) => {
  app = express();
  app.use(helmetConfig);
  app.use(corsConfig);
  app.use(express.json());

  app.use("/api/auth", authRoutes);
  app.use("/api/trade", tradeRoutes);
  app.use("/api/sync", syncRoutes);
  app.use("/api/moderation", moderationRoutes);

  server = createServer(app);
  server.listen(0, () => {
    done();
  });
});

afterAll(async () => {
  // Clean up database tables
  await prisma.userSession.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.inventorySyncLog.deleteMany();
  await prisma.listing.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.tradeSession.deleteMany();
  await prisma.tradeAudit.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.moderationQueue.deleteMany();
  await prisma.moderationLog.deleteMany();
  await prisma.report.deleteMany();
  await prisma.userRiskScore.deleteMany();
  await prisma.securityEvent.deleteMany();
  await prisma.user.deleteMany();

  await prisma.$disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("RBXTRADE Platform Testing", () => {
  let userAToken: string;
  let userBToken: string;
  let userAId: string;
  let userBId: string;
  let listingId: string;
  let offerId: string;

  // 1. AUTHENTICATION & SECURITY TESTS
  test("User A Registration", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        username: "VoidSlayer99",
        password: "securepassword123",
        avatar: "⚔️"
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body.username).toBe("VoidSlayer99");
    expect(res.body.role).toBe("OWNER");
    userAId = res.body.id;
  });

  test("User B Registration", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        username: "CrystalQueen",
        password: "queenpassword456",
        avatar: "💎"
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    userBId = res.body.id;
  });

  test("User A Login - JWT Issuance & Argon2id Verification", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({
        username: "VoidSlayer99",
        password: "securepassword123",
        deviceFingerprint: "device_fingerprint_aaaaa"
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.headers["set-cookie"]).toBeDefined(); // Refresh token HTTP-only cookie set
    userAToken = res.body.accessToken;
  });

  test("User B Login", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({
        username: "CrystalQueen",
        password: "queenpassword456",
        deviceFingerprint: "device_fingerprint_bbbbb"
      });

    expect(res.status).toBe(200);
    userBToken = res.body.accessToken;
  });

  // 2. TRANSACTION AND TRADING TESTS
  test("Seed User inventories directly for testing", async () => {
    // Add verified Shadow Claw (ID: 1) to User A
    await prisma.inventory.create({
      data: {
        userId: userAId,
        itemId: 1,
        quantity: 1,
        verified: true
      }
    });

    // Add verified Celestial Crown (ID: 2) to User B
    await prisma.inventory.create({
      data: {
        userId: userBId,
        itemId: 2,
        quantity: 1,
        verified: true
      }
    });

    const invA = await prisma.inventory.findFirst({ where: { userId: userAId } });
    expect(invA?.itemId).toBe(1);
  });

  test("User A Creates a Listing", async () => {
    const res = await request(app)
      .post("/api/trade/listings")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({
        itemId: 1,
        wantItems: [2],
        minValue: 30000,
        negotiable: true
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    listingId = res.body.id;
  });

  test("User B Sends an Offer on User A's Listing", async () => {
    const res = await request(app)
      .post("/api/trade/offers")
      .set("Authorization", `Bearer ${userBToken}`)
      .send({
        listingId,
        senderItems: [2],
        senderGems: 5000,
        receiverItems: [1],
        receiverGems: 0
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    offerId = res.body.id;
  });

  test("User A Accepts User B's Offer - Atomic Transaction Swops", async () => {
    const res = await request(app)
      .post("/api/trade/offers/accept")
      .set("Authorization", `Bearer ${userAToken}`)
      .send({ offerId });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body).toHaveProperty("tradeSession");

    // Assert that assets were exchanged atomically in the DB
    const finalInvA = await prisma.inventory.findMany({ where: { userId: userAId } });
    const finalInvB = await prisma.inventory.findMany({ where: { userId: userBId } });

    // User A should now own Celestial Crown (ID: 2)
    expect(finalInvA.map(i => i.itemId)).toContain(2);
    expect(finalInvA.map(i => i.itemId)).not.toContain(1);

    // User B should now own Shadow Claw (ID: 1)
    expect(finalInvB.map(i => i.itemId)).toContain(1);
    expect(finalInvB.map(i => i.itemId)).not.toContain(2);
  });

  // 3. ADVANCED MODERATION FILTER TESTS
  test("Moderation Filters - Leetspeak & Forbidden Pattern Detections", () => {
    // Normal link trigger
    const trigger1 = ModerationService.checkText("Check this website https://discord.gg/scam");
    expect(trigger1.isFlagged).toBe(true);

    // Spacing bypass trigger
    const trigger2 = ModerationService.checkText("Send to my p a y p a l");
    expect(trigger2.isFlagged).toBe(true);

    // Leetspeak trigger
    const trigger3 = ModerationService.checkText("Join my d1sc0rd server!");
    expect(trigger3.isFlagged).toBe(true);

    // Clean text trigger
    const clean = ModerationService.checkText("I am ready to trade this staff for your shield.");
    expect(clean.isFlagged).toBe(false);
  });
});
