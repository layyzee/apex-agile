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

// Turn Neon Auth / Better Auth error codes into something a person can act
// on. Raw codes like "Invalid origin" told users nothing.
export function authErrorMessage(error, mode = "in") {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "");
  const status = error?.status || error?.statusCode;
  if (code.includes("USER_ALREADY_EXISTS") || /already exists/i.test(message)) {
    return "An account already exists for this email. Switch to Sign in (same password you used when you created it), or use Forgot password below.";
  }
  if (code === "INVALID_ORIGIN" || /invalid origin/i.test(message)) {
    return `Sign-in only works on the official address. Open ${CANONICAL_ORIGIN} and try again there (preview or www addresses are not trusted).`;
  }
  if (code === "INVALID_EMAIL_OR_PASSWORD" || /invalid email or password/i.test(message)) {
    return mode === "up"
      ? "Could not create the account with those details. Check the email, or sign in if you already have an account."
      : "Email or password does not match an account. Check for typos (use Show to see the password), or tap Forgot password to reset it. New here? Create an account instead.";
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
  if (message && !/^[A-Z_]+$/.test(message)) return message;
  return mode === "up"
    ? "Could not create your account. Check your connection and try again."
    : "Could not sign you in. Check your connection and try again.";
}

export const isAlreadyExists = (error) =>
  String(error?.code || "").toUpperCase().includes("USER_ALREADY_EXISTS") ||
  /already exists/i.test(String(error?.message || ""));
