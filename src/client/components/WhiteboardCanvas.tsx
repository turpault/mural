import type { CSSProperties } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardElement, PenElement, ToolKind } from "../../shared/protocol";
import { useBoardWs } from "../useBoardWs";

type View = { x: number; y: number; scale: number };
type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const CURSOR_BY_HANDLE: Record<Handle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

const MIN_SIZE = 28;
const POSTIT_COLORS = ["#fef08a", "#fecaca", "#bfdbfe", "#bbf7d0", "#e9d5ff"];

function clampScale(s: number) {
  return Math.min(3.2, Math.max(0.12, s));
}

function maxZOf(elements: BoardElement[]) {
  return elements.reduce((m, e) => Math.max(m, e.z), 0);
}

function clientToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  view: View,
) {
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  return { x: (mx - view.x) / view.scale, y: (my - view.y) / view.scale };
}

function applyResize(
  h: Handle,
  base: { x: number; y: number; w: number; h: number },
  dx: number,
  dy: number,
) {
  let { x, y, w, h: hh } = base;
  switch (h) {
    case "e":
      w = Math.max(MIN_SIZE, w + dx);
      break;
    case "se":
      w = Math.max(MIN_SIZE, w + dx);
      hh = Math.max(MIN_SIZE, hh + dy);
      break;
    case "s":
      hh = Math.max(MIN_SIZE, hh + dy);
      break;
    case "sw":
      x += dx;
      w = Math.max(MIN_SIZE, w - dx);
      hh = Math.max(MIN_SIZE, hh + dy);
      break;
    case "w":
      x += dx;
      w = Math.max(MIN_SIZE, w - dx);
      break;
    case "nw":
      x += dx;
      y += dy;
      w = Math.max(MIN_SIZE, w - dx);
      hh = Math.max(MIN_SIZE, hh - dy);
      break;
    case "n":
      y += dy;
      hh = Math.max(MIN_SIZE, hh - dy);
      break;
    case "ne":
      y += dy;
      w = Math.max(MIN_SIZE, w + dx);
      hh = Math.max(MIN_SIZE, hh - dy);
      break;
  }
  return { x, y, w, h: hh };
}

function handleStyle(h: Handle): CSSProperties {
  const p: Record<Handle, [number, number]> = {
    nw: [0, 0],
    n: [50, 0],
    ne: [100, 0],
    e: [100, 50],
    se: [100, 100],
    s: [50, 100],
    sw: [0, 100],
    w: [0, 50],
  };
  const [lx, ly] = p[h];
  return { left: `${lx}%`, top: `${ly}%` };
}

function withPreview(
  el: BoardElement,
  preview: { id: string; x: number; y: number; w: number; h: number } | null,
): BoardElement {
  if (!preview || preview.id !== el.id) return el;
  return {
    ...(el as object),
    x: preview.x,
    y: preview.y,
    w: preview.w,
    h: preview.h,
  } as BoardElement;
}

type Mode =
  | { kind: "pan"; sx: number; sy: number; vx: number; vy: number }
  | { kind: "move"; id: string; ox: number; oy: number; w: number; h: number }
  | { kind: "resize"; id: string; handle: Handle; sx: number; sy: number; base: BoardElement }
  | { kind: "pen"; points: { x: number; y: number }[] };

export function WhiteboardCanvas({
  boardId,
  displayName,
}: {
  boardId: string;
  displayName: string;
}) {
  const { connected, revision, elements, cursors, sendOp, sendCursor } = useBoardWs(
    boardId,
    displayName,
  );
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  const [tool, setTool] = useState<ToolKind>("select");
  const [rectRounded, setRectRounded] = useState(true);
  const [postitColorIx, setPostitColorIx] = useState(0);
  const [view, setView] = useState<View>({ x: 80, y: 60, scale: 1 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [preview, setPreview] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const modeRef = useRef<Mode | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rafM = useRef<number | null>(null);
  const rafR = useRef<number | null>(null);
  const pendingMove = useRef<{ id: string; x: number; y: number } | null>(null);
  const pendingResize = useRef<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const textTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const sorted = useMemo(
    () => [...elements].sort((a, b) => a.z - b.z),
    [elements],
  );

  const selected = sorted.find((e) => e.id === selectedId) ?? null;

  const queueTextPatch = useCallback(
    (id: string, patch: Partial<BoardElement>) => {
      const t = textTimers.current;
      clearTimeout(t[id]);
      t[id] = setTimeout(() => {
        sendOp({ kind: "update", id, patch });
        delete t[id];
      }, 240);
    },
    [sendOp],
  );

  const flushMove = useCallback(() => {
    const p = pendingMove.current;
    pendingMove.current = null;
    rafM.current = null;
    if (!p) return;
    sendOp({ kind: "update", id: p.id, patch: { x: p.x, y: p.y } });
  }, [sendOp]);

  const flushResize = useCallback(() => {
    const p = pendingResize.current;
    pendingResize.current = null;
    rafR.current = null;
    if (!p) return;
    sendOp({
      kind: "update",
      id: p.id,
      patch: { x: p.x, y: p.y, w: p.w, h: p.h },
    });
  }, [sendOp]);

  const scheduleMove = useCallback(
    (id: string, x: number, y: number) => {
      pendingMove.current = { id, x, y };
      if (rafM.current == null) {
        rafM.current = requestAnimationFrame(flushMove);
      }
    },
    [flushMove],
  );

  const scheduleResize = useCallback(
    (id: string, x: number, y: number, w: number, h: number) => {
      pendingResize.current = { id, x, y, w, h };
      if (rafR.current == null) {
        rafR.current = requestAnimationFrame(flushResize);
      }
    },
    [flushResize],
  );


  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        const t = e.target as HTMLElement | null;
        if (
          t &&
          (t.tagName === "INPUT" ||
            t.tagName === "TEXTAREA" ||
            t.tagName === "SELECT" ||
            t.isContentEditable ||
            t.closest("button, a, [role='button']"))
        ) {
          return;
        }
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (!selectedId) return;
        const t = e.target as HTMLElement;
        if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
        e.preventDefault();
        sendOp({ kind: "delete", id: selectedId });
        setSelectedId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [selectedId, sendOp]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const vp = viewportRef.current;
      const m = modeRef.current;
      if (!vp || !m) return;
      const rect = vp.getBoundingClientRect();
      const v = viewRef.current;
      if (m.kind === "pan") {
        const dx = e.clientX - m.sx;
        const dy = e.clientY - m.sy;
        setView({ ...v, x: m.vx + dx, y: m.vy + dy });
        return;
      }
      const w = clientToWorld(e.clientX, e.clientY, rect, v);
      if (m.kind === "move") {
        const nx = w.x - m.ox;
        const ny = w.y - m.oy;
        setPreview({ id: m.id, x: nx, y: ny, w: m.w, h: m.h });
        scheduleMove(m.id, nx, ny);
        return;
      }
      if (m.kind === "resize") {
        const dx = w.x - m.sx;
        const dy = w.y - m.sy;
        const base =
          m.base.type === "rect" ||
          m.base.type === "postit" ||
          m.base.type === "text" ||
          m.base.type === "pen"
            ? {
                x: m.base.x,
                y: m.base.y,
                w: m.base.w,
                h: m.base.h,
              }
            : { x: 0, y: 0, w: 0, h: 0 };
        const g = applyResize(m.handle, base, dx, dy);
        setPreview({ id: m.id, x: g.x, y: g.y, w: g.w, h: g.h });
        scheduleResize(m.id, g.x, g.y, g.w, g.h);
        return;
      }
      if (m.kind === "pen") {
        m.points.push(w);
      }
    };
    const onUp = () => {
      const m = modeRef.current;
      modeRef.current = null;
      setPreview(null);
      if (m?.kind === "pen" && m.points.length > 1) {
        const pts = m.points;
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const pad = 8;
        const bw = Math.max(MIN_SIZE, maxX - minX + pad * 2);
        const bh = Math.max(MIN_SIZE, maxY - minY + pad * 2);
        const nx = minX - pad;
        const ny = minY - pad;
        const norm = pts.map((p) => ({
          x: (p.x - nx) / bw,
          y: (p.y - ny) / bh,
        }));
        const el: PenElement = {
          id: crypto.randomUUID(),
          type: "pen",
          x: nx,
          y: ny,
          w: bw,
          h: bh,
          z: maxZOf(elementsRef.current) + 1,
          stroke: "#e8eef7",
          strokeWidth: 3,
          points: norm,
        };
        sendOp({ kind: "add", element: el });
      }
      flushMove();
      flushResize();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [flushMove, flushResize, scheduleMove, scheduleResize, sendOp]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const v = viewRef.current;
    const wx = (mx - v.x) / v.scale;
    const wy = (my - v.y) / v.scale;
    const delta = e.deltaY;
    const factor = delta < 0 ? 1.08 : 1 / 1.08;
    const ns = clampScale(v.scale * factor);
    setView({ x: mx - wx * ns, y: my - wy * ns, scale: ns });
  };

  const onViewportDown = (e: React.PointerEvent) => {
    const vp = viewportRef.current;
    if (!vp) return;
    if (e.button === 1 || (spaceDown && e.button === 0)) {
      e.preventDefault();
      modeRef.current = {
        kind: "pan",
        sx: e.clientX,
        sy: e.clientY,
        vx: viewRef.current.x,
        vy: viewRef.current.y,
      };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const rect = vp.getBoundingClientRect();
    const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    const z = maxZOf(elementsRef.current) + 1;
    if (tool === "rect") {
      sendOp({
        kind: "add",
        element: {
          id: crypto.randomUUID(),
          type: "rect",
          x: w.x - 100,
          y: w.y - 60,
          w: 200,
          h: 120,
          z,
          fill: "#1e2a3f",
          stroke: "#5b8cff",
          strokeWidth: 2,
          borderRadius: rectRounded ? 14 : 0,
        },
      });
      return;
    }
    if (tool === "postit") {
      sendOp({
        kind: "add",
        element: {
          id: crypto.randomUUID(),
          type: "postit",
          x: w.x - 90,
          y: w.y - 70,
          w: 180,
          h: 140,
          z,
          text: "Note",
          color: POSTIT_COLORS[postitColorIx % POSTIT_COLORS.length]!,
        },
      });
      return;
    }
    if (tool === "text") {
      sendOp({
        kind: "add",
        element: {
          id: crypto.randomUUID(),
          type: "text",
          x: w.x - 80,
          y: w.y - 20,
          w: 220,
          h: 48,
          z,
          content: "Label",
          fontSize: 20,
          color: "#e8eef7",
        },
      });
      return;
    }
    if (tool === "pen") {
      modeRef.current = { kind: "pen", points: [w] };
      vp.setPointerCapture(e.pointerId);
    }
  };

  const onElementDown = (e: React.PointerEvent, el: BoardElement) => {
    if (tool !== "select") return;
    e.stopPropagation();
    setSelectedId(el.id);
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    modeRef.current = {
      kind: "move",
      id: el.id,
      ox: w.x - el.x,
      oy: w.y - el.y,
      w: el.w,
      h: el.h,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onHandleDown = (e: React.PointerEvent, el: BoardElement, h: Handle) => {
    e.stopPropagation();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    modeRef.current = { kind: "resize", id: el.id, handle: h, sx: w.x, sy: w.y, base: el };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onViewportMove = (e: React.PointerEvent) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    sendCursor(w.x, w.y);
  };

  const bringForward = () => {
    if (!selected) return;
    sendOp({ kind: "update", id: selected.id, patch: { z: maxZOf(elementsRef.current) + 1 } });
  };

  const sendBackward = () => {
    if (!selected) return;
    const minZ = elementsRef.current.length ? Math.min(...elementsRef.current.map((x) => x.z)) : 0;
    sendOp({ kind: "update", id: selected.id, patch: { z: minZ - 1 } });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      /* ignore */
    }
  };


  return (
    <div className="boardRoot">
      <header className="topBar">
        <span className={connected ? "badge on" : "badge"}>
          {connected ? "Live" : "Connecting…"}
        </span>
        <span className="badge" title={boardId}>
          board {boardId.length > 14 ? `${boardId.slice(0, 12)}…` : boardId}
        </span>
        <span className="badge">{displayName}</span>
        <span className="badge badgeRev">rev {revision}</span>
        <div className="toolGroup">
          {(
            [
              ["select", "Select"],
              ["postit", "Post-it"],
              ["rect", "Rectangle"],
              ["text", "Text"],
              ["pen", "Pen"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={"toolBtn" + (tool === k ? " active" : "")}
              onClick={() => setTool(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="toolGroup">
          <button
            type="button"
            className={"toolBtn" + (rectRounded ? " active" : "")}
            onClick={() => setRectRounded((r) => !r)}
            title="New rectangles use rounded corners"
          >
            Rounded
          </button>
          <button
            type="button"
            className="toolBtn"
            onClick={() => setPostitColorIx((i) => i + 1)}
            title="Next post-it color"
          >
            Sticky color
          </button>
        </div>
        <div className="toolGroup">
          <button type="button" className="toolBtn" onClick={bringForward} disabled={!selected}>
            Forward
          </button>
          <button type="button" className="toolBtn" onClick={sendBackward} disabled={!selected}>
            Back
          </button>
        </div>
        <div className="spacer" />
        <button type="button" className="toolBtn" onClick={copyLink}>
          Copy link
        </button>
      </header>
      <div
        ref={viewportRef}
        className={"viewport" + (spaceDown ? " panning" : "")}
        role="region"
        aria-label="Whiteboard canvas"
        tabIndex={-1}
        onWheel={onWheel}
        onPointerDown={onViewportDown}
        onPointerMove={onViewportMove}
      >
        <div
          className="world"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <div className="gridLayer" />
          {cursors.map((c, i) => (
            <div
              key={c.sessionId + String(i)}
              className="cursorTag"
              style={{ left: c.boardX, top: c.boardY }}
            >
              {c.name}
            </div>
          ))}
          {sorted.map((el) => {
            const disp = withPreview(el, preview);
            return (
              <div key={el.id}>
                <BoardItem
                  el={disp}
                  selected={el.id === selectedId}
                  tool={tool}
                  onBodyDown={(e) => onElementDown(e, disp)}
                  queueTextPatch={queueTextPatch}
                />
                {selectedId === el.id && tool === "select" && (
                  <div
                    className="el"
                    style={{
                      left: disp.x,
                      top: disp.y,
                      width: disp.w,
                      height: disp.h,
                      zIndex: disp.z + 1,
                      pointerEvents: "none",
                      outline: "none",
                      background: "transparent",
                    }}
                  >
                    {(["nw", "n", "ne", "e", "se", "s", "sw", "w"] as Handle[]).map((h) => (
                      <div
                        key={h}
                        className="handle"
                        style={{
                          ...handleStyle(h),
                          pointerEvents: "auto",
                          cursor: CURSOR_BY_HANDLE[h],
                        }}
                        onPointerDown={(e) => onHandleDown(e, disp, h)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BoardItem({
  el,
  selected,
  tool,
  onBodyDown,
  queueTextPatch,
}: {
  el: BoardElement;
  selected: boolean;
  tool: ToolKind;
  onBodyDown: (e: React.PointerEvent) => void;
  queueTextPatch: (id: string, patch: Partial<BoardElement>) => void;
}) {
  const [postitText, setPostitText] = useState(() =>
    el.type === "postit" ? el.text : "",
  );
  const [label, setLabel] = useState(() => (el.type === "text" ? el.content : ""));

  useEffect(() => {
    if (el.type === "postit") setPostitText(el.text);
  }, [el.type === "postit" ? el.text : null, el.id]);

  useEffect(() => {
    if (el.type === "text") setLabel(el.content);
  }, [el.type === "text" ? el.content : null, el.id]);

  const common = {
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    zIndex: el.z,
  } as const;

  if (el.type === "rect") {
    return (
      <div
        className={"el" + (selected ? " selected" : "")}
        style={{
          ...common,
          background: el.fill,
          border: `${el.strokeWidth}px solid ${el.stroke}`,
          borderRadius: el.borderRadius,
          cursor: tool === "select" ? "move" : "default",
        }}
        onPointerDown={onBodyDown}
      />
    );
  }

  if (el.type === "postit") {
    return (
      <div
        className={"el" + (selected ? " selected" : "")}
        style={{
          ...common,
          background: el.color,
          borderRadius: 4,
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
          padding: 10,
          cursor: tool === "select" ? "move" : "default",
        }}
        onPointerDown={onBodyDown}
      >
        <textarea
          value={postitText}
          onChange={(e) => {
            const v = e.target.value;
            setPostitText(v);
            queueTextPatch(el.id, { text: v } as Partial<BoardElement>);
          }}
          style={{
            width: "100%",
            height: "100%",
            resize: "none",
            border: "none",
            background: "transparent",
            font: "inherit",
            color: "#111827",
            outline: "none",
          }}
          onPointerDown={(e) => e.stopPropagation()}
        />
      </div>
    );
  }

  if (el.type === "text") {
    return (
      <div
        className={"el" + (selected ? " selected" : "")}
        style={{
          ...common,
          color: el.color,
          fontSize: el.fontSize,
          display: "flex",
          alignItems: "center",
          cursor: tool === "select" ? "move" : "default",
        }}
        onPointerDown={onBodyDown}
      >
        <input
          value={label}
          onChange={(e) => {
            const v = e.target.value;
            setLabel(v);
            queueTextPatch(el.id, { content: v } as Partial<BoardElement>);
          }}
          style={{
            width: "100%",
            border: "none",
            background: "transparent",
            color: "inherit",
            fontSize: "inherit",
            font: "inherit",
            outline: "none",
          }}
          onPointerDown={(e) => e.stopPropagation()}
        />
      </div>
    );
  }

  if (el.type === "pen") {
    const pts = el.points.map((p) => `${p.x * el.w},${p.y * el.h}`).join(" ");
    return (
      <svg
        className={"el" + (selected ? " selected" : "")}
        width={el.w}
        height={el.h}
        style={{ ...common, overflow: "visible", cursor: tool === "select" ? "move" : "default" }}
        onPointerDown={onBodyDown}
      >
        <polyline
          fill="none"
          stroke={el.stroke}
          strokeWidth={el.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts}
        />
      </svg>
    );
  }

  return null;
}
