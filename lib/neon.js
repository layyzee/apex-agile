import { neon } from "@neondatabase/serverless";

// Server-only Neon Postgres client. DATABASE_URL injected by Vercel-Neon integration.
// NOTE: lib/db.js is the legacy SQLite layer for old API routes; do not overwrite it.
export const sql = neon(process.env.DATABASE_URL);
