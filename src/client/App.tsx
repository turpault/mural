import { useEffect, useState } from "react";
import type { BoardSnapshot } from "../shared/protocol";
import { STORAGE_NAME_KEY, sanitizeBoardId } from "../shared/protocol";
import { WhiteboardCanvas } from "./components/WhiteboardCanvas";
import { LanguageSwitcher, useI18n } from "./i18n";

function boardIdFromPath(): string | null {
  const m = location.pathname.match(/^\/board\/([^/]+)/);
  return sanitizeBoardId(m?.[1] ?? null);
}

function backupRevisionFromPath(): {
  boardId: string;
  revision: number;
} | null {
  const m = location.pathname.match(/^\/board\/([^/]+)\/backup\/(\d+)\/?$/);
  if (!m) return null;
  const boardId = sanitizeBoardId(m[1]);
  const revision = parseInt(m[2]!, 10);
  if (!boardId || !Number.isFinite(revision) || revision <= 0) return null;
  return { boardId, revision };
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

function BackupBoardRoute({
  boardId,
  backupRevision,
  displayName,
}: {
  boardId: string;
  backupRevision: number;
  displayName: string;
}) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<BoardSnapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSnapshot(null);
    setFailed(false);
    void fetch(
      `/api/boards/${encodeURIComponent(boardId)}/backups/${backupRevision}`,
    )
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<BoardSnapshot>;
      })
      .then((data) => {
        if (!cancelled) setSnapshot(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [boardId, backupRevision]);

  if (failed) {
    return (
      <div className="home">
        <div className="homeCard">
          <div className="homeCardLangRow">
            <LanguageSwitcher />
          </div>
          <p>{t("backup.loadFailed")}</p>
          <a className="btn primary" href={`/board/${encodeURIComponent(boardId)}`}>
            {t("backup.backToLive")}
          </a>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="home">
        <div className="homeCard">
          <div className="homeCardLangRow">
            <LanguageSwitcher />
          </div>
          <p className="muted">{t("backup.loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <WhiteboardCanvas
      boardId={boardId}
      displayName={displayName}
      readOnlyBackup={{
        checkpointRevision: backupRevision,
        snapshot,
      }}
    />
  );
}

export function App() {
  const backupRoute = backupRevisionFromPath();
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
  if (backupRoute) {
    if (backupRoute.boardId !== boardId) {
      return <Home />;
    }
    return (
      <BackupBoardRoute
        boardId={backupRoute.boardId}
        backupRevision={backupRoute.revision}
        displayName={name}
      />
    );
  }
  return <WhiteboardCanvas boardId={boardId} displayName={name} />;
}
