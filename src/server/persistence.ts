import { mkdir, rename } from "node:fs/promises";
import type { BoardElement } from "../shared/protocol";

export type PersistedBoard = {
  revision: number;
  elements: BoardElement[];
};

const DATA_DIR = `${import.meta.dir}/../../data/boards`;

function pathFor(boardId: string) {
  return `${DATA_DIR}/${boardId}.json`;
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

export async function flushAllPending() {
  for (const [id, t] of [...timers]) {
    clearTimeout(t);
    const s = pending.get(id);
    pending.delete(id);
    timers.delete(id);
    if (s) await flushBoard(id, s);
  }
}
