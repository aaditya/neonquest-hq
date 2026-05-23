// HMAC signing for ItemTransfer rows.
//
// Every ownership change is a row in ItemTransfer with a signature over
// the immutable fields (itemId, fromAuth, toAuth, reason, at-as-ISO). The
// signature is per-row, not chained — chain audits are a future sweep job.
//
// Secret comes from env `ITEM_HMAC_SECRET`. In dev (when unset), we fall
// back to a fixed placeholder and log a single warning at module load.
// That keeps tests deterministic without forcing a setup file.

import { createHmac, timingSafeEqual } from "node:crypto";
import { log } from "../log.js";

const ENV_KEY = "ITEM_HMAC_SECRET";
const DEV_DEFAULT = "neonquest-dev-do-not-ship";

const secret = process.env[ENV_KEY] ?? DEV_DEFAULT;
if (secret === DEV_DEFAULT) {
  log.warn(`${ENV_KEY} unset; using dev placeholder. Set it in production.`);
}

export interface TransferPayload {
  itemId: string;
  fromAuth: string | null;
  toAuth: string | null;
  reason: string;
  at: Date;
}

function canonicalize(p: TransferPayload): string {
  // Pipe-delimited to avoid ambiguity. Nulls render as empty strings.
  return [
    p.itemId,
    p.fromAuth ?? "",
    p.toAuth ?? "",
    p.reason,
    p.at.toISOString(),
  ].join("|");
}

export function signTransfer(p: TransferPayload): string {
  return createHmac("sha256", secret).update(canonicalize(p)).digest("hex");
}

export function verifyTransfer(p: TransferPayload, signature: string): boolean {
  const expected = signTransfer(p);
  if (expected.length !== signature.length) return false;
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
}
