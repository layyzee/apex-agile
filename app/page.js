// Phase 0: revamped Apex Agile UI shell.
// The full-suite dynamic UI lives in public/apex-revamp.html (single-file,
// localStorage demo store). Phase 1 (Neon + Better Auth) replaces the
// local store with workspace-scoped API calls; see BACKEND_PLAN.md.
export const metadata = {
  title: "Apex Agile — Platform Core",
  description: "Sprint delivery workspace for Scrum teams: board, backlog, standup, reports and service desk.",
};

export default function Page() {
  return (
    <iframe
      src="/apex-revamp.html"
      title="Apex Agile"
      style={{ border: 0, width: "100vw", height: "100dvh", display: "block" }}
    />
  );
}
