import { type AuthInfo, OAuthError, OAuthErrorCode } from "@modelcontextprotocol/server";
import type { Kysely } from "kysely";
import type { Database } from "../db/schema.ts";
import { hashToken, type Scope } from "./token.ts";

export interface Caller {
  salespersonId: number;
  scopes: Scope[];
}

/**
 * The SDK rejects tokens without an expiry. Demo tokens do not expire, and every request looks
 * the token up again, so this only has to outlive the request.
 */
const VALIDITY_SECONDS = 60;

export function createTokenVerifier(db: Kysely<Database>) {
  return {
    async verifyAccessToken(token: string): Promise<AuthInfo> {
      const row = await db
        .selectFrom("api_tokens")
        .select(["salesperson_id", "scopes"])
        .where("token_hash", "=", hashToken(token))
        .executeTakeFirst();
      if (!row) throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid token");
      return {
        // Left empty on purpose: the raw token is not passed on to tool handlers.
        token: "",
        clientId: `salesperson:${row.salesperson_id}`,
        scopes: row.scopes,
        expiresAt: Math.floor(Date.now() / 1000) + VALIDITY_SECONDS,
        extra: { salespersonId: row.salesperson_id },
      };
    },
  };
}

export function callerFrom(authInfo: AuthInfo | undefined): Caller {
  const salespersonId = authInfo?.extra?.salespersonId;
  if (!authInfo || typeof salespersonId !== "number") throw new Error("Request has no caller");
  return { salespersonId, scopes: authInfo.scopes as Scope[] };
}
