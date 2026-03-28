import { useState } from "react";
import { STORAGE_NAME_KEY, sanitizeBoardId } from "../shared/protocol";
import { WhiteboardCanvas } from "./components/WhiteboardCanvas";
import { LanguageSwitcher, useI18n } from "./i18n";

function boardIdFromPath(): string | null {
  const m = location.pathname.match(/^\/board\/([^/]+)/);
  return sanitizeBoardId(m?.[1] ?? null);
}

function Home() {
  const { t } = useI18n();
  return (
    <div className="home">
      <div className="homeCard">
        <div className="homeCardLangRow">
          <LanguageSwitcher />
        </div>
        <h1>{t("home.title")}</h1>
        <p className="muted">{t("home.subtitle")}</p>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            location.href = `/board/${crypto.randomUUID()}`;
          }}
        >
          {t("home.newBoard")}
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
  const { t } = useI18n();
  const [draft, setDraft] = useState(() => localStorage.getItem(STORAGE_NAME_KEY) ?? "");
  return (
    <div className="home">
      <div className="homeCard">
        <div className="homeCardLangRow">
          <LanguageSwitcher />
        </div>
        <h2>{t("name.title")}</h2>
        <p className="muted">{t("name.subtitle")}</p>
        <input
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("name.placeholder")}
          autoFocus
        />
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            const n = draft.trim() || t("name.anonymous");
            localStorage.setItem(STORAGE_NAME_KEY, n);
            onDone(n);
          }}
        >
          {t("name.continue")}
        </button>
      </div>
    </div>
  );
}

export function App() {
  const boardId = boardIdFromPath();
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
