import { z } from "zod";

// ============================================================================
// AUTH CONTRACTS
// ============================================================================

export const RegisterRequestSchema = z.object({
  username: z.string().min(3).max(20).regex(/^[a-zA-Z0-9_]+$/, {
    message: "Username must contain only alphanumeric characters and underscores"
  }),
  password: z.string().min(8).max(50),
  confirmPassword: z.string().min(8).max(50),
  robloxUsername: z.string().min(3).max(30).regex(/^[A-Za-z0-9_]+$/, {
    message: "Roblox username must contain only letters, numbers, and underscores"
  }),
  avatar: z.string().optional()
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  username: z.string(),
  password: z.string(),
  deviceFingerprint: z.string().min(5)
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

// ============================================================================
// LISTING CONTRACTS
// ============================================================================

export const CreateListingRequestSchema = z.object({
  itemId: z.number().int().positive(),
  wantItems: z.array(z.number().int().positive()),
  minValue: z.number().int().nonnegative(),
  negotiable: z.boolean()
});

export type CreateListingRequest = z.infer<typeof CreateListingRequestSchema>;

// ============================================================================
// OFFER CONTRACTS
// ============================================================================

export const SendOfferRequestSchema = z.object({
  listingId: z.string().uuid(),
  senderItems: z.array(z.number().int().positive()),
  senderGems: z.number().int().nonnegative(),
  receiverItems: z.array(z.number().int().positive()),
  receiverGems: z.number().int().nonnegative()
});

export type SendOfferRequest = z.infer<typeof SendOfferRequestSchema>;

export const CounterOfferRequestSchema = z.object({
  offerId: z.string().uuid(),
  senderItems: z.array(z.number().int().positive()),
  senderGems: z.number().int().nonnegative(),
  receiverItems: z.array(z.number().int().positive()),
  receiverGems: z.number().int().nonnegative()
});

export type CounterOfferRequest = z.infer<typeof CounterOfferRequestSchema>;

// ============================================================================
// INVENTORY SYNC CONTRACTS (Roblox -> Backend)
// ============================================================================

export const InventorySyncRequestSchema = z.object({
  userId: z.string().uuid(),
  items: z.array(z.object({
    itemId: z.number().int().positive(),
    quantity: z.number().int().nonnegative()
  })),
  signature: z.string(), // HMAC signature from Roblox Game Client
  timestamp: z.number().int().positive()
});

export type InventorySyncRequest = z.infer<typeof InventorySyncRequestSchema>;

// ============================================================================
// MODERATION & REPORT CONTRACTS
// ============================================================================

export const CreateReportRequestSchema = z.object({
  reportedUserId: z.string().uuid(),
  reason: z.string().min(5).max(1000)
});

export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;

export const ModActionRequestSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(["WARN", "MUTE", "BAN", "UNBAN", "UNMUTE"]),
  duration: z.number().int().positive().nullable(), // Null for permanent bans
  reason: z.string().min(5).max(500)
});

export type ModActionRequest = z.infer<typeof ModActionRequestSchema>;

export const SubmitAppealRequestSchema = z.object({
  reason: z.string().min(10).max(2000)
});

export type SubmitAppealRequest = z.infer<typeof SubmitAppealRequestSchema>;

// ============================================================================
// BROADCAST & VALUE CONTRACTS
// ============================================================================

export const BroadcastRequestSchema = z.object({
  title: z.string().min(3).max(100),
  content: z.string().min(5).max(2000),
  type: z.enum(["INFO", "WARNING", "CRITICAL"])
});

export type BroadcastRequest = z.infer<typeof BroadcastRequestSchema>;

export const RoleUpdateRequestSchema = z.object({
  role: z.enum(["MEMBER", "ADMIN", "OWNER", "ROLE"])
});

export type RoleUpdateRequest = z.infer<typeof RoleUpdateRequestSchema>;

export const OverrideValueRequestSchema = z.object({
  itemId: z.number().int().positive(),
  newValue: z.number().int().positive()
});

export type OverrideValueRequest = z.infer<typeof OverrideValueRequestSchema>;

// ============================================================================
// PRICE ALERT CONTRACTS
// ============================================================================

export const PriceAlertRequestSchema = z.object({
  itemId: z.number().int().positive(),
  targetValue: z.number().int().positive(),
  condition: z.enum(["ABOVE", "BELOW"])
});

export type PriceAlertRequest = z.infer<typeof PriceAlertRequestSchema>;

export const ItemCreateRequestSchema = z.object({
  name: z.string().min(3).max(80),
  rarity: z.string().min(3).max(30),
  baseValue: z.number().int().positive(),
  copies: z.number().int().positive(),
  demand: z.number().int().min(0).max(100),
  trend: z.number(),
  icon: z.string().min(1).max(50),
  desc: z.string().min(10).max(1000)
});

export type ItemCreateRequest = z.infer<typeof ItemCreateRequestSchema>;

export const ItemUpdateRequestSchema = ItemCreateRequestSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided for update" }
);

export type ItemUpdateRequest = z.infer<typeof ItemUpdateRequestSchema>;

export const WatchlistRequestSchema = z.object({
  itemId: z.number().int().positive()
});

export type WatchlistRequest = z.infer<typeof WatchlistRequestSchema>;

export const ReviewRequestSchema = z.object({
  userId: z.string().uuid(),
  rating: z.number().min(1).max(5),
  text: z.string().min(0).max(500)
});

export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;
