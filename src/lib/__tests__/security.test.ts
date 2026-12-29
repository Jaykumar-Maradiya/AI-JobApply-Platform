import { describe, expect, it } from "vitest";
import { decryptLocalSecret, encryptLocalSecret } from "@/lib/crypto";
import { checkRateLimit } from "@/lib/rate-limit";

describe("local security utilities", () => {
  it("encrypts and decrypts local secrets with AES-256-GCM", () => {
    const plain = "my-local-smtp-or-board-secret";
    const encrypted = encryptLocalSecret(plain);
    expect(encrypted).not.toContain(plain);
    expect(decryptLocalSecret(encrypted)).toBe(plain);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10000).allowed).toBe(false);
  });
});
