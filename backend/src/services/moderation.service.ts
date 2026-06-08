import Tesseract from "tesseract.js";
import prisma from "./db";

// Leetspeak translation map
const LEET_MAP: Record<string, string> = {
  "1": "i", "!": "i", "|": "i",
  "0": "o",
  "3": "e", "€": "e",
  "4": "a", "@": "a",
  "5": "s", "$": "s",
  "7": "t", "+": "t",
  "8": "b",
  "9": "g",
  "z": "s"
};

// Blocked patterns & words
const BLOCKED_WORDS = ["discord", "paypal", "venmo", "cashapp", "upi", "whatsapp", "telegram", "t.me", "discord.gg", "pay", "buy", "sell", "usd", "cash", "robux", "rmt"];

const REGEX_PATTERNS = [
  /\b\d{10,}\b/, // Phone Numbers (10+ digits)
  /[a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-_]+/, // UPI IDs / Emails
  /https?:\/\/\S+/i, // URL Links
  /\b\w+\.(com|net|org|gg|me|info|tk|xyz|link|zip)\b/i, // Shortlinks & Domains
  /\b(paypal|venmo|cashapp|upi|whatsapp|telegram|tele|wa\.me|discord\.gg)\b/i // Core off-platform keywords
];

export class ModerationService {
  
  // 1. Text Normalization & Leetspeak bypass detection
  static normalizeText(text: string): string {
    // Unicode decomposition (normalize accents)
    let normalized = text.normalize("NFKD").toLowerCase();

    // Translate leetspeak substitutes
    let translated = "";
    for (const char of normalized) {
      translated += LEET_MAP[char] || char;
    }

    // Strip whitespace, punctuation, and non-alphanumeric characters to scan continuous text
    return translated.replace(/[^a-z0-9]/g, "");
  }

  // 2. Scan Text for violations
  static checkText(text: string): { isFlagged: boolean; reason: string | null } {
    // Normal Check (Regex)
    for (const pattern of REGEX_PATTERNS) {
      if (pattern.test(text)) {
        return { isFlagged: true, reason: `Pattern match: ${pattern.toString()}` };
      }
    }

    // Normalized Check (Leetspeak & spacing bypass)
    const cleanText = this.normalizeText(text);
    for (const word of BLOCKED_WORDS) {
      if (cleanText.includes(word)) {
        return { isFlagged: true, reason: `Normalized bypass matched blocked keyword: "${word}"` };
      }
    }

    return { isFlagged: false, reason: null };
  }

  // 3. OCR Image Scanning (Tesseract.js)
  static async scanImage(imageBuffer: Buffer): Promise<{ isFlagged: boolean; reason: string | null; text: string }> {
    try {
      const result = await Tesseract.recognize(imageBuffer, "eng");
      const extractedText = result.data.text;
      
      const check = this.checkText(extractedText);
      return {
        isFlagged: check.isFlagged,
        reason: check.isFlagged ? `OCR Match: ${check.reason}` : null,
        text: extractedText
      };
    } catch (err: any) {
      console.error("Tesseract OCR scan failed:", err);
      return { isFlagged: false, reason: null, text: "" };
    }
  }

  // 4. Submit to Moderation Queue
  static async queueFlaggedContent(userId: string, content: string, reason: string, severity: number): Promise<void> {
    await prisma.moderationQueue.create({
      data: {
        userId,
        content,
        reason,
        severity,
        status: "PENDING"
      }
    });

    // Update risk score automatically
    await this.recalculateRiskScore(userId);
  }

  // 5. User Risk Score (0-100) Dynamic Calculator
  static async recalculateRiskScore(userId: string): Promise<number> {
    let score = 0;

    // Weight 1: Moderation Queue entries (+20 points per flagged item)
    const flagsCount = await prisma.moderationQueue.count({
      where: { userId, severity: { gte: 1 } }
    });
    score += flagsCount * 20;

    // Weight 2: Warnings and Moderation history
    const modLogs = await prisma.moderationLog.findMany({
      where: { userId }
    });
    for (const log of modLogs) {
      if (log.action === "WARN") score += 15;
      if (log.action === "MUTE") score += 30;
      if (log.action === "BAN") score += 100;
    }

    // Weight 3: Unresolved reports against this user (+10 points per report)
    const reportsCount = await prisma.report.count({
      where: { reportedUserId: userId, status: "PENDING" }
    });
    score += reportsCount * 10;

    // Constrain score between 0 and 100
    const finalScore = Math.min(100, Math.max(0, score));

    await prisma.userRiskScore.upsert({
      where: { userId },
      update: { score: finalScore, lastUpdated: new Date() },
      create: { userId, score: finalScore }
    });

    return finalScore;
  }
}
