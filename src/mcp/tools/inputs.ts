import { z } from "zod";

/** Bounded by the PostgreSQL integer type, so that a huge ID is invalid input and not a failure. */
export const id = z.number().int().positive().max(2_147_483_647);
