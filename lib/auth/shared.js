// Shared auth constants + plain-language error messages.
// The demo account is public on purpose: it is shown on the landing page,
// owns nothing outside its own seeded demo workspace, and can be reset
// from Settings. It is NOT the owner's account.
export const DEMO_EMAIL = "demo@apexagile.app";
export const DEMO_PASSWORD = "demo12345";
export const DEMO_NAME = "Demo User";
export const CANONICAL_ORIGIN = "https://apex-agile.vercel.app";

// Mobile autofill / keyboards love adding spaces and capitals. The auth
// server rejects " user@example.com " as an invalid email, so always
// normalise before sending. Passwords are never trimmed or changed.
export const normalizeEmail = (value) => String(value || "").trim().toLowerCase();
export const isDemoEmail = (value) => normalizeEmail(value) === DEMO_EMAIL;

// The Neon Auth client THROWS on a failed sign-in/up (401/422) instead of
// returning { error } like vanilla Better Auth, and the thrown value's shape
// varies: code/message/status may sit on the error itself, under .error /
// .cause / .data / .response, or only inside a JSON string. Unwrap every
// known shape before mapping, otherwise real credential errors fall into the
// generic "check your connection" bucket (the PR12 retest failure).
export function unwrapAuthError(error) {
  const seen = new Set();
  const queue = [error];
  let code = "";
  let message = "";
  let status;
  while (queue.length) {
    const cur = queue.shift();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    if (!code && cur.code) code = String(cur.code);
    if (!message && cur.message) message = String(cur.message);
    if (status == null) status = cur.status ?? cur.statusCode ?? cur.response?.status;
    for (const key of ["error", "cause", "data", "body", "response"]) {
      const next = cur[key];
      if (next && typeof next === "object") queue.push(next);
      else if (typeof next === "string" && next.trim().startsWith("{")) {
        try { queue.push(JSON.parse(next)); } catch { /* not JSON */ }
      }
    }
  }
  if (!code && message.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(message);
      code = String(parsed.code || "");
      message = String(parsed.message || message);
    } catch { /* plain message */ }
  }
  return { code: code.toUpperCase(), message, status: Number(status) || undefined };
}

// Only a genuine transport failure (fetch itself rejected, no HTTP status,
// no auth code) may be reported as a connection problem.
export function isNetworkAuthError(error) {
  const { code, message, status } = unwrapAuthError(error);
  if (status || code) return false;
  return (
    error instanceof TypeError ||
    /failed to fetch|network|load failed|fetch failed|ERR_/i.test(message)
  );
}

export const NETWORK_AUTH_MESSAGE =
  "Could not reach the sign-in service. Check your connection and try again.";

// Turn Neon Auth / Better Auth error codes into something a person can act
// on. Raw codes like "Invalid origin" told users nothing.
export function authErrorMessage(error, mode = "in") {
  const { code, message, status } = unwrapAuthError(error);
  if (isAlreadyExists(error) || (mode === "up" && status === 422 && /exist|another email/i.test(message))) {
    return "An account already exists for this email. We've switched you to Sign in — enter the same password you used when you created it, or use Forgot password.";
  }
  if (code === "INVALID_ORIGIN" || /invalid origin/i.test(message)) {
    return `Sign-in only works on the official address. Open ${CANONICAL_ORIGIN} and try again there (preview or www addresses are not trusted).`;
  }
  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    code === "INVALID_CREDENTIALS" ||
    /invalid email or password|invalid credentials/i.test(message) ||
    (mode === "in" && status === 401)
  ) {
    return mode === "up"
      ? "Could not create the account with those details. Check the email, or sign in if you already have an account."
      : "Incorrect email or password. Check for typos (use Show to see the password), or tap Forgot password to reset it. New here? Create an account instead.";
  }
  if (code === "INVALID_EMAIL" || /^invalid email$/i.test(message)) {
    return "That email address does not look valid. Check for spaces or a missing @ and try again.";
  }
  if (code === "PASSWORD_TOO_SHORT" || /password too short/i.test(message)) {
    return "Password is too short. Use at least 8 characters.";
  }
  if (code === "PASSWORD_TOO_LONG" || /password too long/i.test(message)) {
    return "Password is too long. Use at most 128 characters.";
  }
  if (status === 429 || code.includes("RATE") || /too many/i.test(message)) {
    return "Too many attempts. Wait a minute, then try again.";
  }
  if (code === "INVALID_TOKEN" || /invalid token/i.test(message)) {
    return "That reset link is invalid or has expired. Request a new one with Forgot password.";
  }
  if (status >= 500) return "The sign-in service hit a problem. Try again in a moment.";
  if (isNetworkAuthError(error)) return NETWORK_AUTH_MESSAGE;
  if (message && !/^[A-Z_]+$/.test(message) && !/failed to fetch/i.test(message)) return message;
  return mode === "up"
    ? "Could not create your account. Try again in a moment."
    : "Could not sign you in. Try again in a moment.";
}

export const isAlreadyExists = (error) => {
  const { code, message } = unwrapAuthError(error);
  return code.includes("USER_ALREADY_EXISTS") || /already exists/i.test(message);
};
