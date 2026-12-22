import type { ColumnType, Generated, JSONColumnType } from "kysely";
import type { Scope } from "../auth/token.ts";
import type { QuoteStatus, Violation } from "../domain/quote.ts";

/** int8 columns are read as bigint, so money never becomes a float. */
type Cents = ColumnType<bigint, bigint, bigint>;
type CreatedAt = ColumnType<Date, Date | string | undefined, never>;

export interface Database {
  salespeople: { id: Generated<number>; name: string; email: string };
  customers: { id: Generated<number>; name: string };
  invoices: {
    id: Generated<number>;
    customer_id: number;
    amount_cents: Cents;
    /** YYYY-MM-DD */
    due_date: string;
    paid_at: Date | string | null;
  };
  quotes: {
    id: Generated<number>;
    salesperson_id: number;
    customer_id: number;
    status: QuoteStatus;
    discount_bps: number;
    created_at: CreatedAt;
    updated_at: ColumnType<Date, Date | string | undefined, Date | string>;
  };
  quote_items: {
    id: Generated<number>;
    quote_id: number;
    description: string;
    quantity: number;
    unit_price_cents: Cents;
    unit_cost_cents: Cents;
  };
  approval_requests: {
    id: Generated<number>;
    quote_id: number;
    requested_by: number;
    status: "pending" | "approved" | "rejected";
    /** Violations as they were at submission. Write with JSON.stringify. */
    violations: JSONColumnType<Violation[]>;
    created_at: CreatedAt;
  };
  audit_log: {
    id: Generated<bigint>;
    occurred_at: CreatedAt;
    salesperson_id: number;
    action: string;
    requested_quote_id: string | null;
    outcome: "allowed" | "denied" | "error";
    reason: string;
    request_id: string;
  };
  api_tokens: {
    id: Generated<number>;
    salesperson_id: number;
    token_hash: string;
    scopes: Scope[];
    created_at: CreatedAt;
  };
}
