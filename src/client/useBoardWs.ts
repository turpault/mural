import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardElement, ClientOpMessage, ServerMessage } from "../shared/protocol";
import { applyPatchToElements } from "./boardUtils";
import {
  inverseOpForState,
  type HistoryEntry,
  pushUndoEntry,
} from "./boardHistory";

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
  const elementsRef = useRef<BoardElement[]>([]);
  elementsRef.current = elements;

  const undoStackRef = useRef<HistoryEntry[]>([]);
  const redoStackRef = useRef<HistoryEntry[]>([]);
  const [undoLen, setUndoLen] = useState(0);
  const [redoLen, setRedoLen] = useState(0);

  const clearHistory = useCallback(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoLen(0);
    setRedoLen(0);
  }, []);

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
        clearHistory();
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
  }, [boardId, sessionId, clearHistory]);

  const sendOp = useCallback(
    (op: ClientOpMessage["op"]) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const before = elementsRef.current;
      const inv = inverseOpForState(op, before);
      if (inv) {
        undoStackRef.current = pushUndoEntry(undoStackRef.current, {
          forward: op,
          inverse: inv,
        });
        redoStackRef.current = [];
        setUndoLen(undoStackRef.current.length);
        setRedoLen(0);
      }
      setElements((prev) => applyPatchToElements(prev, op));
      ws.send(JSON.stringify({ t: "op", name: displayName, op } satisfies ClientOpMessage));
    },
    [displayName],
  );

  const undo = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1]!;
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = pushUndoEntry(redoStackRef.current, entry);
    setUndoLen(undoStackRef.current.length);
    setRedoLen(redoStackRef.current.length);
    setElements((prev) => applyPatchToElements(prev, entry.inverse));
    ws.send(
      JSON.stringify({ t: "op", name: displayName, op: entry.inverse } satisfies ClientOpMessage),
    );
  }, [displayName]);

  const redo = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const entry = stack[stack.length - 1]!;
    redoStackRef.current = stack.slice(0, -1);
    undoStackRef.current = pushUndoEntry(undoStackRef.current, entry);
    setUndoLen(undoStackRef.current.length);
    setRedoLen(redoStackRef.current.length);
    setElements((prev) => applyPatchToElements(prev, entry.forward));
    ws.send(
      JSON.stringify({ t: "op", name: displayName, op: entry.forward } satisfies ClientOpMessage),
    );
  }, [displayName]);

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

  return {
    connected,
    revision,
    elements,
    cursors,
    sendOp,
    sendCursor,
    undo,
    redo,
    canUndo: undoLen > 0,
    canRedo: redoLen > 0,
  };
}
