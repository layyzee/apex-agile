"use client";
// One sign-in/up flow shared by the landing page and /login, so the two
// can never diverge again. Every step is verified: after auth we confirm
// the session cookie actually stuck (GET /api/workspace) and that a
// workspace exists, instead of reloading blindly and bouncing the user
// back to the landing page looking like sign-in failed.
import { authClient } from "./client";
import { ISSUE_KEY_RE, issueParamFromUrl } from "../issue-link";
import {
  DEMO_EMAIL,
  DEMO_NAME,
  DEMO_PASSWORD,
  NETWORK_AUTH_MESSAGE,
  authErrorMessage,
  isAlreadyExists,
  isNetworkAuthError,
  isDemoEmail,
  normalizeEmail,
} from "./shared";

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { "content-type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const post = (url, body) =>
  fetchJson(url, { method: "POST", body: JSON.stringify(body || {}) });

// Make sure the signed-in user has a workspace. Returns { error } with a
// human message, or {} on success. Demo users get their seeded workspace.
async function ensureWorkspace(email, name) {
  if (isDemoEmail(email)) {
    const seed = await post("/api/demo/seed", {});
    if (!seed.ok) {
      return {
        error:
          "Signed in to the demo account, but the demo workspace could not be prepared. Try again in a moment.",
      };
    }
    return {};
  }
  let ws = await fetchJson("/api/workspace");
  if (ws.status === 401) {
    return {
      error:
        "You signed in, but this browser did not keep the session cookie. Allow cookies for this site (or leave private/incognito mode), then sign in again.",
    };
  }
  if (!ws.ok) {
    return { error: "Signed in, but your workspace could not be loaded. Try again in a moment." };
  }
  if (!ws.data?.workspaces?.length) {
    const label = (name || email.split("@")[0] || "My").trim();
    const created = await post("/api/workspace", { name: `${label}'s workspace` });
    if (!created.ok) {
      return {
        error:
          "Your account is ready, but creating your workspace failed. Sign in again and it will retry automatically.",
      };
    }
    ws = await fetchJson("/api/workspace");
    if (!ws.data?.workspaces?.length) {
      return { error: "Workspace was created but could not be loaded yet. Refresh the page." };
    }
  }
  return {};
}

// mode: "in" | "up". Returns { error, alreadyExists } or {} then caller reloads.
export async function signInOrUp({ mode, name, email, password, invite }) {
  const cleanEmail = normalizeEmail(email);
  const cleanName = String(name || "").trim() || cleanEmail.split("@")[0];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { error: "Enter a valid email address, like you@company.com." };
  }
  if (!password || password.length < 8) {
    return { error: "Password needs at least 8 characters." };
  }
  if (mode === "up" && !String(name || "").trim() && !isDemoEmail(cleanEmail)) {
    return { error: "Tell us your name so the team sees it." };
  }
  let res;
  try {
    res =
      mode === "up"
        ? await authClient.signUp.email({ name: cleanName, email: cleanEmail, password })
        : await authClient.signIn.email({ email: cleanEmail, password });
  } catch (err) {
    // Neon Auth throws on 401/422 instead of returning { error }: map the
    // thrown credential error, reserve the network message for real
    // transport failures.
    return {
      error: authErrorMessage(err, mode),
      alreadyExists: isAlreadyExists(err),
    };
  }
  if (res?.error) {
    return {
      error: authErrorMessage(res.error, mode),
      alreadyExists: isAlreadyExists(res.error),
    };
  }
  if (invite) {
    const accepted = await post("/api/ws/invites/accept", { token: invite }).catch(() => null);
    if (accepted && !accepted.ok && accepted.status !== 401) {
      // Invite problems must not block sign-in; the workspace check below
      // still guarantees the user lands somewhere usable.
    }
  }
  return ensureWorkspace(cleanEmail, cleanName);
}

// Public demo: sign in, creating the demo account on first ever use.
// The seed endpoint only ever acts for this exact email and only inside
// the demo workspace, so this cannot touch anyone else's data.
export async function signInDemo() {
  // Neon Auth throws on failure rather than returning { error }; normalise
  // both styles so first-ever demo use still creates the account.
  const attempt = async (fn) => {
    try {
      const res = await fn();
      return res?.error ? { error: res.error } : {};
    } catch (err) {
      return { error: err };
    }
  };
  const signIn = await attempt(() =>
    authClient.signIn.email({ email: DEMO_EMAIL, password: DEMO_PASSWORD })
  );
  if (signIn.error) {
    if (isNetworkAuthError(signIn.error)) return { error: NETWORK_AUTH_MESSAGE };
    const up = await attempt(() =>
      authClient.signUp.email({ name: DEMO_NAME, email: DEMO_EMAIL, password: DEMO_PASSWORD })
    );
    if (up.error && isAlreadyExists(up.error)) {
      // Account exists but the public password no longer matches (someone
      // changed it). Say so plainly instead of looping.
      return {
        error:
          "The demo account password has been changed, so the public demo login no longer works. Create your own free account instead.",
      };
    }
    if (up.error) return { error: authErrorMessage(up.error, "in") };
  }
  return ensureWorkspace(DEMO_EMAIL, DEMO_NAME);
}

export async function requestPasswordReset(email) {
  const cleanEmail = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { error: "Type your account email above first, then tap Forgot password." };
  }
  if (isDemoEmail(cleanEmail)) {
    return {
      error: `The demo account password is public: ${DEMO_PASSWORD}. Just sign in with it.`,
    };
  }
  try {
    const res = await post("/api/auth/request-password-reset", {
      email: cleanEmail,
      redirectTo: (() => { const k = issueParamFromUrl(); return `${window.location.origin}/login${k && ISSUE_KEY_RE.test(k) ? `?issue=${encodeURIComponent(k.toUpperCase())}` : ""}`; })(),
    });
    if (!res.ok) return { error: authErrorMessage(res.data, "in") };
  } catch {
    return { error: NETWORK_AUTH_MESSAGE };
  }
  return {
    notice: `If an account exists for ${cleanEmail}, a password reset link is on its way to that inbox. Check spam too.`,
  };
}

export async function resetPassword(token, newPassword) {
  if (!newPassword || newPassword.length < 8) {
    return { error: "New password needs at least 8 characters." };
  }
  try {
    const res = await post("/api/auth/reset-password", { token, newPassword });
    if (!res.ok) return { error: authErrorMessage(res.data, "in") };
  } catch {
    return { error: NETWORK_AUTH_MESSAGE };
  }
  return { notice: "Password updated. Sign in with your new password." };
}
