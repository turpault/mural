import indexHtml from "./index.html";
import type { BoardElement, ClientMessage, ClientOpMessage } from "./shared/protocol";
import { sanitizeBoardId } from "./shared/protocol";
import {
  flushAllPending,
  listBackups,
  loadBackupFile,
  loadBoard,
  scheduleSave,
  writeBoardFile,
  writeRevisionBackup,
  type PersistedBoard,
} from "./server/persistence";
import {
  allCursors,
  roomBroadcastAll,
  roomJoin,
  roomLeave,
  type SocketData,
} from "./server/rooms";

const boards = new Map<string, PersistedBoard>();

async function getBoardState(boardId: string): Promise<PersistedBoard> {
  let s = boards.get(boardId);
  if (!s) {
    s = await loadBoard(boardId);
    boards.set(boardId, s);
  }
  return s;
}

function mergeElement(el: BoardElement, patch: Partial<BoardElement>): BoardElement {
  return { ...(el as object), ...(patch as object) } as BoardElement;
}

function applyOp(state: PersistedBoard, op: ClientOpMessage["op"]): boolean {
  switch (op.kind) {
    case "add": {
      state.elements = state.elements.filter((e) => e.id !== op.element.id);
      state.elements.push(op.element);
      state.revision += 1;
      return true;
    }
    case "update": {
      const i = state.elements.findIndex((e) => e.id === op.id);
      if (i === -1) return false;
      state.elements[i] = mergeElement(state.elements[i], op.patch);
      state.revision += 1;
      return true;
    }
    case "delete": {
      const before = state.elements.length;
      state.elements = state.elements.filter((e) => e.id !== op.id);
      if (state.elements.length === before) return false;
      state.revision += 1;
      return true;
    }
  }
}

const server = Bun.serve<SocketData>({
  port: Number(process.env.PORT) || 3000,
  development: true,
  routes: {
    "/": indexHtml,
    "/board/*": indexHtml,
  },
  async fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === "/health") {
      return Response.json({ status: "ok" });
    }

    const listM = url.pathname.match(/^\/api\/boards\/([^/]+)\/backups\/?$/);
    if (listM && req.method === "GET") {
      const boardId = sanitizeBoardId(listM[1]);
      if (!boardId) return new Response("Invalid board", { status: 400 });
      const entries = await listBackups(boardId);
      return Response.json({ backups: entries });
    }

    const oneM = url.pathname.match(/^\/api\/boards\/([^/]+)\/backups\/(\d+)\/?$/);
    if (oneM && req.method === "GET") {
      const boardId = sanitizeBoardId(oneM[1]);
      const rev = Number(oneM[2]);
      if (!boardId || !Number.isFinite(rev) || rev <= 0) {
        return new Response("Invalid request", { status: 400 });
      }
      const snap = await loadBackupFile(boardId, rev);
      if (!snap) return new Response("Not found", { status: 404 });
      return Response.json(snap);
    }

    const promM = url.pathname.match(/^\/api\/boards\/([^/]+)\/promote-backup\/?$/);
    if (promM && req.method === "POST") {
      const boardId = sanitizeBoardId(promM[1]);
      if (!boardId) return new Response("Invalid board", { status: 400 });
      let body: { revision?: number };
      try {
        body = (await req.json()) as { revision?: number };
      } catch {
        return new Response("Bad JSON", { status: 400 });
      }
      const checkpointRevision = body.revision;
      if (typeof checkpointRevision !== "number" || checkpointRevision <= 0) {
        return new Response("Invalid revision", { status: 400 });
      }
      const backup = await loadBackupFile(boardId, checkpointRevision);
      if (!backup) return new Response("Backup not found", { status: 404 });
      const state = await getBoardState(boardId);
      const newState: PersistedBoard = {
        revision: state.revision + 1,
        elements: structuredClone(backup.elements),
      };
      boards.set(boardId, newState);
      scheduleSave(boardId, newState);
      const snapPayload = JSON.stringify({
        t: "snapshot",
        revision: newState.revision,
        elements: newState.elements,
      } satisfies import("./shared/protocol").ServerSnapshotMessage);
      roomBroadcastAll(boardId, snapPayload);
      return Response.json({
        ok: true,
        revision: newState.revision,
      });
    }

    const dupM = url.pathname.match(/^\/api\/boards\/([^/]+)\/duplicate\/?$/);
    if (dupM && req.method === "POST") {
      const sourceId = sanitizeBoardId(dupM[1]);
      if (!sourceId) return new Response("Invalid board", { status: 400 });
      const state = await getBoardState(sourceId);
      const newBoardId = crypto.randomUUID();
      if (!sanitizeBoardId(newBoardId)) {
        return new Response("Could not allocate id", { status: 500 });
      }
      const copy: PersistedBoard = {
        revision: state.revision,
        elements: structuredClone(state.elements),
      };
      boards.set(newBoardId, copy);
      await writeBoardFile(newBoardId, copy);
      return Response.json({ newBoardId });
    }

    if (url.pathname === "/ws") {
      const boardId = sanitizeBoardId(url.searchParams.get("boardId"));
      if (!boardId) return new Response("Missing boardId", { status: 400 });
      const ok = srv.upgrade(req, {
        data: { boardId, name: "Anonymous" },
      });
      if (ok) return undefined as unknown as Response;
      return new Response("WebSocket upgrade failed", { status: 500 });
    }
    return new Response("Not Found", { status: 404 });
  },
  websocket: {
    async open(ws) {
      const { boardId } = ws.data;
      const state = await getBoardState(boardId);
      roomJoin(boardId, ws);
      ws.send(
        JSON.stringify({
          t: "snapshot",
          revision: state.revision,
          elements: state.elements,
        } satisfies import("./shared/protocol").ServerSnapshotMessage),
      );
    },
    async message(ws, message) {
      const text = typeof message === "string" ? message : new TextDecoder().decode(message);
      let data: ClientMessage;
      try {
        data = JSON.parse(text) as ClientMessage;
      } catch {
        return;
      }
      const { boardId } = ws.data;
      if (data.t === "cursor") {
        ws.data.name = data.name || ws.data.name;
        ws.data.sessionId = data.sessionId || ws.data.sessionId;
        ws.data.cursor = { x: data.boardX, y: data.boardY };
        const payload = JSON.stringify({
          t: "cursors",
          peers: allCursors(boardId),
        } satisfies import("./shared/protocol").ServerCursorsMessage);
        roomBroadcastAll(boardId, payload);
        return;
      }
      if (data.t === "op") {
        if (data.name) ws.data.name = data.name;
        const state = await getBoardState(boardId);
        const ok = applyOp(state, data.op);
        if (!ok) return;
        scheduleSave(boardId, state);
        void writeRevisionBackup(boardId, state).catch(() => {
          /* ignore backup IO errors */
        });
        const payload = JSON.stringify({
          t: "patch",
          revision: state.revision,
          op: data.op,
        } satisfies import("./shared/protocol").ServerPatchMessage);
        roomBroadcastAll(boardId, payload);
      }
    },
    close(ws) {
      roomLeave(ws.data.boardId, ws);
    },
  },
});

function shutdown() {
  void flushAllPending().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`Listening on ${server.url}`);
