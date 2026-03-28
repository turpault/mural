import { mkdir, readdir, rename, stat } from "node:fs/promises";
import type { BoardElement } from "../shared/protocol";

export type PersistedBoard = {
  revision: number;
  elements: BoardElement[];
};

const DATA_DIR = `${import.meta.dir}/../../data/boards`;
const BACKUPS_ROOT = `${DATA_DIR}/backups`;

function pathFor(boardId: string) {
  return `${DATA_DIR}/${boardId}.json`;
}

export function backupDirFor(boardId: string) {
  return `${BACKUPS_ROOT}/${boardId}`;
}

function backupFilePath(boardId: string, revision: number) {
  return `${backupDirFor(boardId)}/rev-${revision}.json`;
}

/** Writes a snapshot when `revision` is a positive multiple of 100 (after that many ops). */
export async function writeRevisionBackup(boardId: string, state: PersistedBoard) {
  if (state.revision <= 0 || state.revision % 100 !== 0) return;
  const json = JSON.stringify({
    revision: state.revision,
    elements: state.elements,
  });
  const dir = backupDirFor(boardId);
  await mkdir(dir, { recursive: true });
  const p = backupFilePath(boardId, state.revision);
  const tmp = `${p}.${process.pid}.tmp`;
  await Bun.write(tmp, json);
  await rename(tmp, p);
}

export type BackupListEntry = { revision: number; savedAt: string };

export async function listBackups(boardId: string): Promise<BackupListEntry[]> {
  const dir = backupDirFor(boardId);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: BackupListEntry[] = [];
  for (const name of names) {
    const m = /^rev-(\d+)\.json$/.exec(name);
    if (!m) continue;
    const revision = Number(m[1]);
    if (!Number.isFinite(revision) || revision <= 0) continue;
    try {
      const st = await stat(`${dir}/${name}`);
      out.push({
        revision,
        savedAt: new Date(st.mtimeMs).toISOString(),
      });
    } catch {
      out.push({ revision, savedAt: "" });
    }
  }
  out.sort((a, b) => b.revision - a.revision);
  return out;
}

export async function loadBackupFile(
  boardId: string,
  checkpointRevision: number,
): Promise<PersistedBoard | null> {
  const p = backupFilePath(boardId, checkpointRevision);
  const f = Bun.file(p);
  if (!(await f.exists())) return null;
  try {
    const j = (await f.json()) as PersistedBoard;
    if (typeof j?.revision !== "number" || !Array.isArray(j?.elements)) return null;
    return { revision: j.revision, elements: j.elements };
  } catch {
    return null;
  }
}

export async function ensureDataDir() {
  await mkdir(DATA_DIR, { recursive: true });
}

export async function loadBoard(boardId: string): Promise<PersistedBoard> {
  await ensureDataDir();
  const p = pathFor(boardId);
  const f = Bun.file(p);
  if (!(await f.exists())) {
    return { revision: 0, elements: [] };
  }
  try {
    const j = (await f.json()) as PersistedBoard;
    if (typeof j?.revision !== "number" || !Array.isArray(j?.elements)) {
      return { revision: 0, elements: [] };
    }
    return { revision: j.revision, elements: j.elements };
  } catch {
    return { revision: 0, elements: [] };
  }
}

const pending = new Map<string, PersistedBoard>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleSave(boardId: string, state: PersistedBoard, delayMs = 350) {
  pending.set(boardId, state);
  const prev = timers.get(boardId);
  if (prev) clearTimeout(prev);
  timers.set(
    boardId,
    setTimeout(() => {
      timers.delete(boardId);
      const s = pending.get(boardId);
      pending.delete(boardId);
      if (s) void flushBoard(boardId, s);
    }, delayMs),
  );
}

async function flushBoard(boardId: string, state: PersistedBoard) {
  await ensureDataDir();
  const p = pathFor(boardId);
  const tmp = `${p}.${process.pid}.tmp`;
  await Bun.write(tmp, JSON.stringify(state, null, 2));
  await rename(tmp, p);
}

/** Immediate write (e.g. new board from duplicate); bypasses debounced save queue. */
export async function writeBoardFile(boardId: string, state: PersistedBoard) {
  await flushBoard(boardId, state);
}

export async function flushAllPending() {
  for (const [id, t] of [...timers]) {
    clearTimeout(t);
    const s = pending.get(id);
    pending.delete(id);
    timers.delete(id);
    if (s) await flushBoard(id, s);
  }
}
