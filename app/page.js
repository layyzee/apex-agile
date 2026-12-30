// Revamp A: LocalMind-quiet glass UI with the B keyboard model.
// Signed in, data syncs through /api/ws/* (Neon). Signed out, the landing
// page offers real sign-in or the labelled Demo workspace.
// public/apex-revamp.html is kept unlinked as a fallback shell.
import App from "../components/apex/App";

export const metadata = {
  title: "Apex Agile — Sprint work, without the chip soup",
  description:
    "A calm board, backlog, sprints, reports and docs for Scrum teams. Roles, WIP limits and metrics derived from your issues.",
};

export default function Page() {
  return <App />;
}
