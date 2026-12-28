import { createNeonAuth } from "@neon/auth/next/server";

// Managed Better Auth (Neon). Env vars are set in Vercel dashboard only:
// NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET (32+ chars).
export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET },
});
