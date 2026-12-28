import { auth } from "./server";
import { sql } from "../neon";

export async function requireUser() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return null;
  return session.user;
}

export async function requireMembership(userId, workspaceId) {
  const rows = await sql`
    select role from memberships
    where workspace_id = ${workspaceId} and user_id = ${userId} limit 1`;
  return rows[0]?.role || null;
}
