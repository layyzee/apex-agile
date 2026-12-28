import { neon } from "@neondatabase/serverless";

// Server-only. DATABASE_URL is injected by the Vercel-Neon integration.
export const sql = neon(process.env.DATABASE_URL);
