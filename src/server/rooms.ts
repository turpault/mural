type Ws = import("bun").ServerWebSocket<SocketData>;

export type SocketData = {
  boardId: string;
  name: string;
  sessionId?: string;
  cursor?: { x: number; y: number };
};

const rooms = new Map<string, Set<Ws>>();

export function roomJoin(boardId: string, ws: Ws) {
  let set = rooms.get(boardId);
  if (!set) {
    set = new Set();
    rooms.set(boardId, set);
  }
  set.add(ws);
}

export function roomLeave(boardId: string, ws: Ws) {
  const set = rooms.get(boardId);
  if (!set) return;
  set.delete(ws);
  if (set.size === 0) rooms.delete(boardId);
}

export function roomBroadcast(boardId: string, data: string, except?: Ws) {
  const set = rooms.get(boardId);
  if (!set) return;
  for (const ws of set) {
    if (ws !== except) ws.send(data);
  }
}

export function roomBroadcastAll(boardId: string, data: string) {
  const set = rooms.get(boardId);
  if (!set) return;
  for (const ws of set) ws.send(data);
}

export function cursorsPayload(boardId: string, except: Ws) {
  const set = rooms.get(boardId);
  if (!set) return [] as { name: string; boardX: number; boardY: number }[];
  const out: { name: string; boardX: number; boardY: number }[] = [];
  for (const ws of set) {
    if (ws === except) continue;
    const c = ws.data.cursor;
    if (c)
      out.push({
        name: ws.data.name || "Anonymous",
        boardX: c.x,
        boardY: c.y,
      });
  }
  return out;
}

export type CursorPeer = {
  name: string;
  sessionId: string;
  boardX: number;
  boardY: number;
};

export function allCursors(boardId: string): CursorPeer[] {
  const set = rooms.get(boardId);
  if (!set) return [];
  const out: CursorPeer[] = [];
  for (const ws of set) {
    const c = ws.data.cursor;
    if (c)
      out.push({
        name: ws.data.name || "Anonymous",
        sessionId: ws.data.sessionId ?? "",
        boardX: c.x,
        boardY: c.y,
      });
  }
  return out;
}

