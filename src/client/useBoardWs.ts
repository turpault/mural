import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardElement, ClientOpMessage, ServerMessage } from "../shared/protocol";
import { applyPatchToElements } from "./boardUtils";

const SESSION_KEY = "whiteboard_session";

function getSessionId() {
  let s = sessionStorage.getItem(SESSION_KEY);
  if (!s) {
    s = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, s);
  }
  return s;
}

export function useBoardWs(boardId: string, displayName: string) {
  const sessionId = useMemo(() => getSessionId(), []);
  const [connected, setConnected] = useState(false);
  const [revision, setRevision] = useState(0);
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [cursors, setCursors] = useState<
    { name: string; sessionId: string; boardX: number; boardY: number }[]
  >([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${location.host}/ws?boardId=${encodeURIComponent(boardId)}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data) as ServerMessage;
      if (msg.t === "snapshot") {
        setRevision(msg.revision);
        setElements(msg.elements);
      } else if (msg.t === "patch") {
        setRevision(msg.revision);
        setElements((prev) => applyPatchToElements(prev, msg.op));
      } else if (msg.t === "cursors") {
        setCursors(msg.peers.filter((p) => p.sessionId !== sessionId));
      }
    };
    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [boardId, sessionId]);

  const sendOp = useCallback(
    (op: ClientOpMessage["op"]) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ t: "op", name: displayName, op } satisfies ClientOpMessage));
    },
    [displayName],
  );

  const sendCursor = useCallback(
    (boardX: number, boardY: number) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          t: "cursor",
          name: displayName,
          sessionId,
          boardX,
          boardY,
        }),
      );
    },
    [displayName, sessionId],
  );

  return { connected, revision, elements, cursors, sendOp, sendCursor };
}
