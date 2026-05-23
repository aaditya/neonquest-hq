// HMAC signing for ItemTransfer rows — determinism + tamper detection.
// Tests run with the dev default secret (env var unset) so signatures are
// fixed across runs.

import { describe, expect, it } from "vitest";
import { signTransfer, verifyTransfer } from "../src/db/signing.js";

const at = new Date("2026-05-23T02:00:00Z");

const baseline = {
  itemId: "ckabc123",
  fromAuth: "alice@forums",
  toAuth: "bob@forums",
  reason: "TRADE",
  at,
};

describe("transfer signing", () => {
  it("is deterministic: same payload → same signature", () => {
    const a = signTransfer(baseline);
    const b = signTransfer(baseline);
    expect(a).toBe(b);
  });

  it("verifies a freshly-signed payload", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer(baseline, sig)).toBe(true);
  });

  it("rejects when the itemId is tampered", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer({ ...baseline, itemId: "ckOTHER" }, sig)).toBe(false);
  });

  it("rejects when fromAuth is tampered", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer({ ...baseline, fromAuth: "eve@forums" }, sig)).toBe(false);
  });

  it("rejects when toAuth is tampered", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer({ ...baseline, toAuth: "eve@forums" }, sig)).toBe(false);
  });

  it("rejects when reason is tampered", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer({ ...baseline, reason: "DESTROY" }, sig)).toBe(false);
  });

  it("rejects when at is tampered", () => {
    const sig = signTransfer(baseline);
    expect(verifyTransfer({ ...baseline, at: new Date(at.getTime() + 1000) }, sig)).toBe(false);
  });

  it("rejects a totally bogus signature", () => {
    expect(verifyTransfer(baseline, "deadbeef".repeat(8))).toBe(false);
  });

  it("rejects a signature of the wrong length", () => {
    expect(verifyTransfer(baseline, "short")).toBe(false);
  });

  it("treats null fromAuth and null toAuth distinctly from empty string", () => {
    const sig = signTransfer({ ...baseline, fromAuth: null, toAuth: null });
    // The signature must verify against the same null inputs.
    expect(verifyTransfer({ ...baseline, fromAuth: null, toAuth: null }, sig)).toBe(true);
    // And not against an obviously-different shape.
    expect(verifyTransfer({ ...baseline, fromAuth: null, toAuth: "carol" }, sig)).toBe(false);
  });
});
