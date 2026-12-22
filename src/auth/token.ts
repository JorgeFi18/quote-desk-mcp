import { createHash } from "node:crypto";

export const SCOPES = ["quotes:read", "quotes:submit"] as const;
export type Scope = (typeof SCOPES)[number];

/** Only this hash is stored. A fast hash is enough for long random tokens, not for passwords. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
