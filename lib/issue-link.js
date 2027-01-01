// Issue deep links across sign-in: /?issue=KEY must survive landing,
// /login and the post-sign-in redirect to "/". Only a validated issue
// key is ever carried — never a caller-supplied path — so there is no
// open-redirect surface. sessionStorage is the fallback for auth
// redirects that strip the query; it is consumed once and expires.
export const ISSUE_KEY_RE = /^[A-Za-z][A-Za-z0-9]{0,9}-\d{1,7}$/;
const STASH_KEY = "apex-pending-issue";
const STASH_TTL_MS = 30 * 60 * 1000;

export function issueParamFromUrl() {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("issue");
}

// Remember a pending deep link before any sign-in hop. Malformed values
// are kept (capped) so the workspace can still say so honestly instead
// of silently dropping the link.
export function stashIssueLink() {
  const raw = issueParamFromUrl();
  if (!raw) return;
  try {
    sessionStorage.setItem(STASH_KEY, JSON.stringify({ raw: raw.slice(0, 32), ts: Date.now() }));
  } catch { /* storage unavailable: the URL param still carries it */ }
}

// Read-and-delete: a stashed link resolves exactly once.
export function consumeStashedIssue() {
  try {
    const text = sessionStorage.getItem(STASH_KEY);
    if (!text) return null;
    sessionStorage.removeItem(STASH_KEY);
    const { raw, ts } = JSON.parse(text);
    if (!raw || Date.now() - ts > STASH_TTL_MS) return null;
    return raw;
  } catch {
    return null;
  }
}

// Where to land after sign-in: home, plus the pending issue if any.
// The URL param wins; the stash covers redirects that stripped it.
export function postSignInUrl() {
  const raw = issueParamFromUrl() || consumeStashedIssue();
  if (raw && ISSUE_KEY_RE.test(raw)) return `/?issue=${encodeURIComponent(raw.toUpperCase())}`;
  return "/";
}
