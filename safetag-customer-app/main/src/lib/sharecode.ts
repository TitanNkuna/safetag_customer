import { createHmac, randomBytes } from "crypto";

// No I, O, 0, 1 - avoids look-alike characters when typing a code by hand.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars -> 256 % 32 === 0, so no modulo bias
export const SHARE_CODE_TTL_HOURS = 48;

/** Returns e.g. "SAFE-K7M2-X9PQ". Shown to the owner once, never stored in plain text. */
export function generateShareCode(): string {
  const bytes = randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) raw += ALPHABET[bytes[i]! % ALPHABET.length];
  return `SAFE-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/**
 * Accepts whatever the user pasted (any case, with/without dashes or spaces)
 * and returns the canonical 8 characters, or null if it can't be a valid code.
 */
export function normaliseShareCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("SAFE")) s = s.slice(4);
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(s)) return null;
  return s;
}

/** Keyed hash: a database leak alone is not enough to recover or brute-force codes. */
export function hashShareCode(normalised: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET is missing or too short.");
  }
  return createHmac("sha256", secret).update(normalised).digest("hex");
}

export function shareCodeHint(code: string): string {
  return code.slice(-4);
}
