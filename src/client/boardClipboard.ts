import type { BoardElement } from "../shared/protocol";

export const BOARD_CLIPBOARD_MIME = "application/x-collab-whiteboard";

export function isEditableClipboardTarget(): boolean {
  const t = document.activeElement;
  if (!t || !(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (t.isContentEditable) return true;
  return false;
}

const PASTE_OFFSET = 28;

export function safeExternalUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(t, typeof location !== "undefined" ? location.href : undefined);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
    return null;
  } catch {
    return null;
  }
}

export function safeImageSrc(src: string): string | null {
  if (typeof src !== "string" || !src) return null;
  if (src.startsWith("data:image/")) {
    const m = src.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i);
    return m ? src : null;
  }
  try {
    const u = new URL(src, typeof location !== "undefined" ? location.href : undefined);
    if (u.protocol === "https:") return u.href;
    if (u.protocol === "http:" && typeof location !== "undefined" && location.protocol === "http:")
      return u.href;
    return null;
  } catch {
    return null;
  }
}

function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

const TEXT_PLACEMENT_H = new Set(["left", "center", "right"]);
const TEXT_PLACEMENT_V = new Set(["top", "middle", "bottom"]);

function validTextPlacementH(x: unknown): boolean {
  return typeof x === "string" && TEXT_PLACEMENT_H.has(x);
}

function validTextPlacementV(x: unknown): boolean {
  return typeof x === "string" && TEXT_PLACEMENT_V.has(x);
}

export function validateElement(x: unknown): BoardElement | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.type !== "string") return null;
  if (!isNum(o.x) || !isNum(o.y) || !isNum(o.w) || !isNum(o.h) || !isNum(o.z)) return null;
  if (o.locked !== undefined && typeof o.locked !== "boolean") return null;

  switch (o.type) {
    case "rect":
      if (
        typeof o.fill !== "string" ||
        typeof o.stroke !== "string" ||
        !isNum(o.strokeWidth) ||
        !isNum(o.borderRadius)
      )
        return null;
      if (o.content !== undefined && typeof o.content !== "string") return null;
      if (o.fontSize !== undefined && !isNum(o.fontSize)) return null;
      if (o.fontFamily !== undefined && typeof o.fontFamily !== "string") return null;
      if (o.textColor !== undefined && typeof o.textColor !== "string") return null;
      if (o.textPlacementH !== undefined && !validTextPlacementH(o.textPlacementH)) return null;
      if (o.textPlacementV !== undefined && !validTextPlacementV(o.textPlacementV)) return null;
      if (o.linkUrl !== undefined && typeof o.linkUrl !== "string") return null;
      return o as unknown as BoardElement;
    case "postit":
      if (typeof o.text !== "string" || typeof o.color !== "string") return null;
      if (o.linkUrl !== undefined && typeof o.linkUrl !== "string") return null;
      if (o.fontSize !== undefined && !isNum(o.fontSize)) return null;
      if (o.fontFamily !== undefined && typeof o.fontFamily !== "string") return null;
      if (o.textColor !== undefined && typeof o.textColor !== "string") return null;
      if (o.textPlacementH !== undefined && !validTextPlacementH(o.textPlacementH)) return null;
      if (o.textPlacementV !== undefined && !validTextPlacementV(o.textPlacementV)) return null;
      return o as unknown as BoardElement;
    case "text":
      if (typeof o.content !== "string" || !isNum(o.fontSize) || typeof o.color !== "string")
        return null;
      if (o.fontFamily !== undefined && typeof o.fontFamily !== "string") return null;
      if (o.textPlacementH !== undefined && !validTextPlacementH(o.textPlacementH)) return null;
      if (o.textPlacementV !== undefined && !validTextPlacementV(o.textPlacementV)) return null;
      return o as unknown as BoardElement;
    case "pen":
      if (typeof o.stroke !== "string" || !isNum(o.strokeWidth) || !Array.isArray(o.points))
        return null;
      for (const p of o.points) {
        if (!p || typeof p !== "object") return null;
        const q = p as Record<string, unknown>;
        if (!isNum(q.x) || !isNum(q.y)) return null;
      }
      return o as unknown as BoardElement;
    case "image":
      if (typeof o.src !== "string" || !safeImageSrc(o.src)) return null;
      if (o.linkUrl !== undefined && typeof o.linkUrl !== "string") return null;
      return o as unknown as BoardElement;
    default:
      return null;
  }
}

export function cloneElementsForPaste(
  elements: BoardElement[],
  pasteCenterX: number,
  pasteCenterY: number,
  startZ: number,
): BoardElement[] {
  if (elements.length === 0) return [];
  const minX = Math.min(...elements.map((e) => e.x));
  const minY = Math.min(...elements.map((e) => e.y));
  let z = startZ;
  const out: BoardElement[] = [];
  for (const el of elements) {
    const raw = structuredClone(el) as Record<string, unknown>;
    raw.id = crypto.randomUUID();
    raw.x = el.x - minX + pasteCenterX;
    raw.y = el.y - minY + pasteCenterY;
    raw.z = z++;
    const v = validateElement(raw);
    if (v) out.push(v);
  }
  return out;
}

export type ParsedBoardClipboard = {
  elements: BoardElement[];
  /** Original board ids at copy time; used to paste near live items if still present. */
  sourceIds?: string[];
};

export function parseBoardClipboardPayload(raw: string): ParsedBoardClipboard | null {
  try {
    const data = JSON.parse(raw) as {
      v?: number;
      elements?: unknown;
      sourceIds?: unknown;
    };
    if (data?.v !== 1 || !Array.isArray(data.elements)) return null;
    const out: BoardElement[] = [];
    for (const item of data.elements) {
      const el = validateElement(item);
      if (el) out.push(el);
    }
    if (out.length === 0) return null;
    let sourceIds: string[] | undefined;
    if (Array.isArray(data.sourceIds)) {
      const ids = data.sourceIds.filter((x): x is string => typeof x === "string");
      if (ids.length === out.length) sourceIds = ids;
    }
    return { elements: out, sourceIds };
  } catch {
    return null;
  }
}

export function serializeBoardClipboardPayload(
  elements: BoardElement[],
  sourceIds?: string[],
): string {
  const payload: { v: 1; elements: BoardElement[]; sourceIds?: string[] } = {
    v: 1,
    elements,
  };
  if (sourceIds && sourceIds.length === elements.length) {
    payload.sourceIds = sourceIds;
  }
  return JSON.stringify(payload);
}

/** Top-left of pasted selection bbox in world space (see `cloneElementsForPaste`). */
export function resolvePasteBboxTopLeft(params: {
  clipboardElements: BoardElement[];
  sourceIds: string[] | undefined;
  boardElements: BoardElement[];
  pointerWorld: { x: number; y: number } | null;
  viewportCenterWorld: { x: number; y: number };
}): { x: number; y: number } {
  const ox = PASTE_OFFSET;
  const { clipboardElements: els, sourceIds: src, boardElements } = params;
  if (src && src.length > 0 && src.length === els.length) {
    const live: BoardElement[] = [];
    for (const id of src) {
      const e = boardElements.find((x) => x.id === id);
      if (!e) {
        live.length = 0;
        break;
      }
      live.push(e);
    }
    if (live.length === src.length) {
      const minX = Math.min(...live.map((e) => e.x));
      const minY = Math.min(...live.map((e) => e.y));
      return { x: minX + ox, y: minY + ox };
    }
  }
  const base = params.pointerWorld ?? params.viewportCenterWorld;
  return { x: base.x + ox, y: base.y + ox };
}

export function pickImageFromDataTransfer(cd: DataTransfer): File | null {
  if (cd.files?.length) {
    for (let i = 0; i < cd.files.length; i++) {
      const f = cd.files[i];
      if (f?.type.startsWith("image/")) return f;
    }
  }
  for (const item of cd.items) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      return item.getAsFile();
    }
  }
  return null;
}

export { PASTE_OFFSET };
