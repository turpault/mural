import { useMemo, useState } from "react";
import { STORAGE_NAME_KEY, sanitizeBoardId } from "../shared/protocol";
import { WhiteboardCanvas } from "./components/WhiteboardCanvas";

function boardIdFromPath(): string | null {
  const m = location.pathname.match(/^\/board\/([^/]+)/);
  return sanitizeBoardId(m?.[1] ?? null);
}

function Home() {
  return (
    <div className="home">
      <div className="homeCard">
        <h1>Collab whiteboard</h1>
        <p className="muted">Open a board, share the URL — no login.</p>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            location.href = `/board/${crypto.randomUUID()}`;
          }}
        >
          New board
        </button>
      </div>
    </div>
  );
}

function NameGate({
  onDone,
}: {
  onDone: (name: string) => void;
}) {
  const [draft, setDraft] = useState(() => localStorage.getItem(STORAGE_NAME_KEY) ?? "");
  return (
    <div className="home">
      <div className="homeCard">
        <h2>Your name</h2>
        <p className="muted">Shown to collaborators near live cursors.</p>
        <input
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="e.g. Alex"
          autoFocus
        />
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            const n = draft.trim() || "Anonymous";
            localStorage.setItem(STORAGE_NAME_KEY, n);
            onDone(n);
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}

export function App() {
  const boardId = useMemo(() => boardIdFromPath(), []);
  const [name, setName] = useState<string | null>(() =>
    typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_NAME_KEY) : null,
  );
  const [gate, setGate] = useState(() => {
    if (typeof localStorage === "undefined") return true;
    return !localStorage.getItem(STORAGE_NAME_KEY);
  });

  if (!boardId) return <Home />;
  if (gate || !name) {
    return (
      <NameGate
        onDone={(n) => {
          setName(n);
          setGate(false);
        }}
      />
    );
  }
  return <WhiteboardCanvas boardId={boardId} displayName={name} />;
}
