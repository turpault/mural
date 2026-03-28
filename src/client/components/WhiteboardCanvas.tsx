import type { CSSProperties, JSX } from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BoardElement,
  BoardSnapshot,
  PenElement,
  TextPlacementH,
  TextPlacementV,
  ToolKind,
} from "../../shared/protocol";
import {
  BOARD_CLIPBOARD_MIME,
  cloneElementsForPaste,
  isEditableClipboardTarget,
  parseBoardClipboardPayload,
  PASTE_OFFSET,
  pickImageFromDataTransfer,
  resolvePasteBboxTopLeft,
  safeExternalUrl,
  safeImageSrc,
  serializeBoardClipboardPayload,
  type ParsedBoardClipboard,
} from "../boardClipboard";
import { useBoardWs } from "../useBoardWs";
import { LanguageSwitcher, useI18n, type MessageKey } from "../i18n";
import {
  clampToolDockPosition,
  loadToolDockPrefs,
  saveToolDockPrefs,
  type ToolDockPrefsV1,
} from "../toolDockPrefs";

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

const DEFAULT_TEXT_FONT = '"DM Sans", system-ui, sans-serif';

function isTextFieldTarget(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  if (!t || !(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return t.isContentEditable;
}

function isBoardElementLocked(el: BoardElement | undefined): boolean {
  return !!el?.locked;
}

function IconUndo() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </svg>
  );
}

function IconRedo() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
    </svg>
  );
}

function IconDockLeft() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="3" y="5" width="6" height="14" rx="1.5" />
      <path d="M14 9h8M14 12h8M14 15h8" />
    </svg>
  );
}

function IconToolSelect(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M4 3.5v11.5l3.8-2.85 2.9 6.35 2.35-1.05L10.5 11 16 9.5 4 3.5z" />
    </svg>
  );
}

function IconToolPostit(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v12l4 4h8a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z" />
      <path d="M14 2v8h-6" />
    </svg>
  );
}

function IconToolRect(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="5" y="6" width="14" height="12" rx="2" />
    </svg>
  );
}

function IconToolText(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M4 5h16M12 5v15" />
    </svg>
  );
}

function IconToolPen(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M12 19h7" />
      <path d="M17 3a2.8 2.8 0 0 1 4 4L9 19H5v-4L17 3z" />
    </svg>
  );
}

function IconSnap(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2m8-16h2a2 2 0 0 1 2 2v2m0 8v2a2 2 0 0 1-2 2h-2" />
      <circle cx="8" cy="8" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="16" cy="8" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="8" cy="16" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="16" cy="16" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconZoomFit(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M15 3h6v6M9 21H3v-6M21 3l-6.5 6.5M3 21l6.5-6.5" />
      <rect x="8" y="8" width="8" height="8" rx="1" />
    </svg>
  );
}

/** Stacked pages — past checkpoints / backups */
function IconBackupHistory(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M7 3h8l3 3v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M15 3v4h4" />
      <path d="M4 8h3a2 2 0 0 1 2 2v11" />
    </svg>
  );
}

/** Offset duplicate — copy board */
function IconDuplicateBoard(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="3" y="3" width="12" height="15" rx="2" />
      <rect x="8" y="7" width="12" height="15" rx="2" />
    </svg>
  );
}

/** Restore backup snapshot as the live board (document + promote arrow) */
function IconRestoreToLive(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
      <path d="M15 2v6h6" />
      <path d="M12 11v8" />
      <path d="m9 15 3-3 3 3" />
    </svg>
  );
}

function IconPromoteBusySpinner(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden={true}
    >
      <path d="M12 2a10 10 0 1 1-2.64 19.54" />
    </svg>
  );
}

function IconAlignTop(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M4 5h16" />
      <rect x="7" y="8" width="10" height="12" rx="1" />
    </svg>
  );
}

function IconAlignBottom(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="7" y="4" width="10" height="12" rx="1" />
      <path d="M4 19h16" />
    </svg>
  );
}

function IconAlignLeft(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M5 4v16" />
      <rect x="8" y="6" width="12" height="12" rx="1" />
    </svg>
  );
}

function IconAlignRight(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="4" y="6" width="12" height="12" rx="1" />
      <path d="M19 4v16" />
    </svg>
  );
}

function IconCenterH(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M12 4v16" />
      <rect x="5" y="8" width="5" height="8" rx="0.5" />
      <rect x="14" y="8" width="5" height="8" rx="0.5" />
    </svg>
  );
}

function IconCenterV(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M4 12h16" />
      <rect x="8" y="5" width="8" height="5" rx="0.5" />
      <rect x="8" y="14" width="8" height="5" rx="0.5" />
    </svg>
  );
}

function IconDistributeH(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="4" y="7" width="4" height="10" rx="0.5" />
      <rect x="10" y="7" width="4" height="10" rx="0.5" />
      <rect x="16" y="7" width="4" height="10" rx="0.5" />
      <path d="M8 12h2M14 12h2" />
    </svg>
  );
}

function IconDistributeV(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="7" y="4" width="10" height="4" rx="0.5" />
      <rect x="7" y="10" width="10" height="4" rx="0.5" />
      <rect x="7" y="16" width="10" height="4" rx="0.5" />
      <path d="M12 8v2M12 14v2" />
    </svg>
  );
}

const LAYER_ALIGN_TOOLBAR: {
  kind: AlignDistributeKind;
  minSelected: 2 | 3;
  labelKey: MessageKey;
  titleKey: MessageKey;
  Icon: () => JSX.Element;
}[] = [
  {
    kind: "top",
    minSelected: 2,
    labelKey: "layer.alignTop",
    titleKey: "layer.alignTopTitle",
    Icon: IconAlignTop,
  },
  {
    kind: "bottom",
    minSelected: 2,
    labelKey: "layer.alignBottom",
    titleKey: "layer.alignBottomTitle",
    Icon: IconAlignBottom,
  },
  {
    kind: "left",
    minSelected: 2,
    labelKey: "layer.alignLeft",
    titleKey: "layer.alignLeftTitle",
    Icon: IconAlignLeft,
  },
  {
    kind: "right",
    minSelected: 2,
    labelKey: "layer.alignRight",
    titleKey: "layer.alignRightTitle",
    Icon: IconAlignRight,
  },
  {
    kind: "centerH",
    minSelected: 2,
    labelKey: "layer.centerH",
    titleKey: "layer.centerHTitle",
    Icon: IconCenterH,
  },
  {
    kind: "centerV",
    minSelected: 2,
    labelKey: "layer.centerV",
    titleKey: "layer.centerVTitle",
    Icon: IconCenterV,
  },
  {
    kind: "distributeH",
    minSelected: 3,
    labelKey: "layer.distributeH",
    titleKey: "layer.distributeHTitle",
    Icon: IconDistributeH,
  },
  {
    kind: "distributeV",
    minSelected: 3,
    labelKey: "layer.distributeV",
    titleKey: "layer.distributeVTitle",
    Icon: IconDistributeV,
  },
];

function IconExternalLink() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function ItemLinkAnchor({ href }: { href: string }) {
  const { t } = useI18n();
  return (
    <a
      className="elItemLinkIcon"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={t("link.openTitle")}
      aria-label={t("link.openAria")}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <IconExternalLink />
    </a>
  );
}

function IconLockClosed() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function IconLockOpen() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 7.5-1" />
    </svg>
  );
}

function ElementLockChip({
  elementId,
  locked,
  onToggle,
}: {
  elementId: string;
  locked: boolean;
  onToggle: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="elItemLockIcon"
      title={locked ? t("lock.unlockTitle") : t("lock.lockTitle")}
      aria-label={locked ? t("lock.unlockAria") : t("lock.lockAria")}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(elementId);
      }}
    >
      {locked ? <IconLockClosed /> : <IconLockOpen />}
    </button>
  );
}

const POSTIT_COLOR_META: { value: string; labelKey: MessageKey }[] = [
  { value: "#fef08a", labelKey: "opt.yellow" },
  { value: "#fecaca", labelKey: "opt.pink" },
  { value: "#bfdbfe", labelKey: "opt.blue" },
  { value: "#bbf7d0", labelKey: "opt.green" },
  { value: "#e9d5ff", labelKey: "opt.purple" },
  { value: "#fed7aa", labelKey: "opt.orange" },
];

const TEXT_FONT_META: { value: string; labelKey: MessageKey }[] = [
  { value: DEFAULT_TEXT_FONT, labelKey: "opt.dmSans" },
  { value: "Georgia, serif", labelKey: "opt.georgia" },
  { value: "ui-monospace, monospace", labelKey: "opt.monospace" },
  { value: "system-ui, sans-serif", labelKey: "opt.systemUi" },
  {
    value: "Baskerville, 'Times New Roman', serif",
    labelKey: "opt.baskerville",
  },
];

const TEXT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48] as const;

const TEXT_COLOR_META: { value: string; labelKey: MessageKey }[] = [
  { value: "#e8eef7", labelKey: "opt.light" },
  { value: "#111827", labelKey: "opt.dark" },
  { value: "#5b8cff", labelKey: "opt.blue" },
  { value: "#f87171", labelKey: "opt.red" },
  { value: "#86efac", labelKey: "opt.green" },
  { value: "#fef08a", labelKey: "opt.yellow" },
  { value: "#e9d5ff", labelKey: "opt.lilac" },
];

const TEXT_PLACEMENT_H_META: { value: TextPlacementH; labelKey: MessageKey }[] =
  [
    { value: "left", labelKey: "opt.placementLeft" },
    { value: "center", labelKey: "opt.placementCenter" },
    { value: "right", labelKey: "opt.placementRight" },
  ];

const TEXT_PLACEMENT_V_META: { value: TextPlacementV; labelKey: MessageKey }[] =
  [
    { value: "top", labelKey: "opt.placementTop" },
    { value: "middle", labelKey: "opt.placementMiddle" },
    { value: "bottom", labelKey: "opt.placementBottom" },
  ];

const TOOL_DOCK_DEFS: {
  id: ToolKind;
  labelKey: MessageKey;
  hintKey: MessageKey;
  Icon: () => JSX.Element;
}[] = [
  { id: "select", labelKey: "tool.select", hintKey: "tool.hintSelect", Icon: IconToolSelect },
  { id: "postit", labelKey: "tool.postit", hintKey: "tool.hintPostit", Icon: IconToolPostit },
  { id: "rect", labelKey: "tool.rect", hintKey: "tool.hintRect", Icon: IconToolRect },
  { id: "text", labelKey: "tool.text", hintKey: "tool.hintText", Icon: IconToolText },
  { id: "pen", labelKey: "tool.pen", hintKey: "tool.hintPen", Icon: IconToolPen },
];

function flexJustifyForPlacementV(v: TextPlacementV): CSSProperties["justifyContent"] {
  return v === "top" ? "flex-start" : v === "bottom" ? "flex-end" : "center";
}

function flexAlignForPlacementV(v: TextPlacementV): CSSProperties["alignItems"] {
  return v === "top" ? "flex-start" : v === "bottom" ? "flex-end" : "center";
}

function clampScale(s: number) {
  return Math.min(3.2, Math.max(0.12, s));
}

/** Per wheel/pinch zoom step (Ctrl+wheel / trackpad pinch). Lower = slower zoom. */
const WHEEL_ZOOM_STEP = 1.04;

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

/** Screen-space band converted to world; hover ≈ selection when using creation tools. */
const CREATION_BORDER_PX = 12;

/** Matches `.gridLayer` `background-size` in `styles.css` (world units). */
const BOARD_GRID_STEP = 24;

const SNAP_STORAGE_KEY = "planner-snap-enabled";

function snapScalarToGrid(v: number, step: number = BOARD_GRID_STEP): number {
  return Math.round(v / step) * step;
}

function snapResizeBoxToGrid(
  x: number,
  y: number,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  const x2 = x + w;
  const y2 = y + h;
  let nx = snapScalarToGrid(x);
  let ny = snapScalarToGrid(y);
  let nx2 = snapScalarToGrid(x2);
  let ny2 = snapScalarToGrid(y2);
  let nw = nx2 - nx;
  let nh = ny2 - ny;
  if (nw < MIN_SIZE) {
    nw = Math.max(MIN_SIZE, Math.round(w / BOARD_GRID_STEP) * BOARD_GRID_STEP);
    nx2 = nx + nw;
  }
  if (nh < MIN_SIZE) {
    nh = Math.max(MIN_SIZE, Math.round(h / BOARD_GRID_STEP) * BOARD_GRID_STEP);
    ny2 = ny + nh;
  }
  return { x: nx, y: ny, w: nw, h: nh };
}

type SelectionLayoutEntry = { id: string; x: number; y: number; w: number; h: number };

type AlignDistributeKind =
  | "top"
  | "bottom"
  | "left"
  | "right"
  | "centerH"
  | "centerV"
  | "distributeH"
  | "distributeV";

function bboxUnionFromBoxes(
  items: { x: number; y: number; w: number; h: number }[],
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of items) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  return { minX, minY, maxX, maxY };
}

function collectSelectedLayout(
  elements: BoardElement[],
  selectedIds: string[],
): SelectionLayoutEntry[] {
  const out: SelectionLayoutEntry[] = [];
  for (const id of selectedIds) {
    const e = elements.find((x) => x.id === id);
    if (e) out.push({ id: e.id, x: e.x, y: e.y, w: e.w, h: e.h });
  }
  return out;
}

function computeAlignDistributePositions(
  kind: AlignDistributeKind,
  items: SelectionLayoutEntry[],
): Map<string, { x: number; y: number }> {
  const m = new Map<string, { x: number; y: number }>();
  if (items.length === 0) return m;
  const u = bboxUnionFromBoxes(items);
  const cx = (u.minX + u.maxX) / 2;
  const cy = (u.minY + u.maxY) / 2;

  if (kind === "top") {
    for (const r of items) m.set(r.id, { x: r.x, y: u.minY });
  } else if (kind === "bottom") {
    for (const r of items) m.set(r.id, { x: r.x, y: u.maxY - r.h });
  } else if (kind === "left") {
    for (const r of items) m.set(r.id, { x: u.minX, y: r.y });
  } else if (kind === "right") {
    for (const r of items) m.set(r.id, { x: u.maxX - r.w, y: r.y });
  } else if (kind === "centerH") {
    for (const r of items) m.set(r.id, { x: cx - r.w / 2, y: r.y });
  } else if (kind === "centerV") {
    for (const r of items) m.set(r.id, { x: r.x, y: cy - r.h / 2 });
  } else if (kind === "distributeH" && items.length >= 2) {
    const sorted = [...items].sort((a, b) => a.x - b.x);
    const leftEdge = sorted[0].x;
    const rightEdge = sorted[sorted.length - 1].x + sorted[sorted.length - 1].w;
    const sumW = sorted.reduce((s, r) => s + r.w, 0);
    const n = sorted.length;
    const gap = (rightEdge - leftEdge - sumW) / (n - 1);
    let curX = leftEdge;
    for (const r of sorted) {
      m.set(r.id, { x: curX, y: r.y });
      curX += r.w + gap;
    }
  } else if (kind === "distributeV" && items.length >= 2) {
    const sorted = [...items].sort((a, b) => a.y - b.y);
    const topEdge = sorted[0].y;
    const bottomEdge = sorted[sorted.length - 1].y + sorted[sorted.length - 1].h;
    const sumH = sorted.reduce((s, r) => s + r.h, 0);
    const n = sorted.length;
    const gap = (bottomEdge - topEdge - sumH) / (n - 1);
    let curY = topEdge;
    for (const r of sorted) {
      m.set(r.id, { x: r.x, y: curY });
      curY += r.h + gap;
    }
  }
  return m;
}

function isCreationTool(t: ToolKind): boolean {
  return t !== "select";
}

function hitElementBorderRegion(
  wx: number,
  wy: number,
  el: { x: number; y: number; w: number; h: number },
  bandWorld: number,
): "outside" | "inside" | "border" {
  const { x, y, w, h } = el;
  if (wx < x || wx > x + w || wy < y || wy > y + h) return "outside";
  const tw = Math.min(bandWorld, w / 2);
  const th = Math.min(bandWorld, h / 2);
  if (w <= 2 * tw || h <= 2 * th) return "border";
  const ix0 = x + tw;
  const ix1 = x + w - tw;
  const iy0 = y + th;
  const iy1 = y + h - th;
  if (wx < ix0 || wx > ix1 || wy < iy0 || wy > iy1) return "border";
  return "inside";
}

/** Axis-aligned intersection in world space (strictly positive area for both rects). */
function rectsIntersect(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return (
    aw > 0 &&
    ah > 0 &&
    bw > 0 &&
    bh > 0 &&
    ax < bx + bw &&
    ax + aw > bx &&
    ay < by + bh &&
    ay + ah > by
  );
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

type LayoutBox = { x: number; y: number; w: number; h: number };

function displayEl(
  el: BoardElement,
  resizePreview: { id: string; x: number; y: number; w: number; h: number } | null,
  dragBox: { ids: string[]; dx: number; dy: number } | null,
  optimisticById: Record<string, LayoutBox>,
): BoardElement {
  let e = el;
  const opt = optimisticById[el.id];
  if (opt) {
    e = {
      ...(e as object),
      x: opt.x,
      y: opt.y,
      w: opt.w,
      h: opt.h,
    } as BoardElement;
  }
  if (resizePreview && resizePreview.id === el.id) {
    e = {
      ...(e as object),
      x: resizePreview.x,
      y: resizePreview.y,
      w: resizePreview.w,
      h: resizePreview.h,
    } as BoardElement;
  }
  if (dragBox && dragBox.ids.includes(el.id)) {
    e = {
      ...(e as object),
      x: e.x + dragBox.dx,
      y: e.y + dragBox.dy,
    } as BoardElement;
  }
  return e;
}

const ZOOM_FIT_PADDING_PX = 48;

function boundsFromDisplayedElements(
  list: BoardElement[],
  resizePreview: { id: string; x: number; y: number; w: number; h: number } | null,
  dragBox: { ids: string[]; dx: number; dy: number } | null,
  optimisticById: Record<string, LayoutBox>,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (list.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of list) {
    const d = displayEl(el, resizePreview, dragBox, optimisticById);
    minX = Math.min(minX, d.x);
    minY = Math.min(minY, d.y);
    maxX = Math.max(maxX, d.x + d.w);
    maxY = Math.max(maxY, d.y + d.h);
  }
  return { minX, minY, maxX, maxY };
}

function viewToFitBounds(
  vpW: number,
  vpH: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  padPx: number,
): View {
  const cw = Math.max(1, bounds.maxX - bounds.minX);
  const ch = Math.max(1, bounds.maxY - bounds.minY);
  const innerW = Math.max(1, vpW - 2 * padPx);
  const innerH = Math.max(1, vpH - 2 * padPx);
  const scale = clampScale(Math.min(innerW / cw, innerH / ch));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return {
    x: vpW / 2 - cx * scale,
    y: vpH / 2 - cy * scale,
    scale,
  };
}

/** Union of content bbox and current viewport in world space, padded (for minimap). */
function overviewRectForBirdEye(
  elBounds: { minX: number; minY: number; maxX: number; maxY: number } | null,
  v: View,
  vpW: number,
  vpH: number,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const vw = vpW / v.scale;
  const vh = vpH / v.scale;
  const vL = -v.x / v.scale;
  const vT = -v.y / v.scale;
  let minX = vL;
  let minY = vT;
  let maxX = vL + vw;
  let maxY = vT + vh;
  if (elBounds) {
    minX = Math.min(minX, elBounds.minX);
    minY = Math.min(minY, elBounds.minY);
    maxX = Math.max(maxX, elBounds.maxX);
    maxY = Math.max(maxY, elBounds.maxY);
  }
  const bw = Math.max(maxX - minX, 1);
  const bh = Math.max(maxY - minY, 1);
  const padX = Math.max(64, bw * 0.12);
  const padY = Math.max(64, bh * 0.12);
  return {
    minX: minX - padX,
    minY: minY - padY,
    maxX: maxX + padX,
    maxY: maxY + padY,
  };
}

type Mode =
  | { kind: "pan"; sx: number; sy: number; vx: number; vy: number }
  | {
      kind: "pendingMove";
      primaryId: string;
      ox: number;
      oy: number;
      starts: Record<string, { x: number; y: number }>;
      primaryStart: { x: number; y: number };
      pointerClientX: number;
      pointerClientY: number;
    }
  | {
      kind: "move";
      primaryId: string;
      ox: number;
      oy: number;
      starts: Record<string, { x: number; y: number }>;
      primaryStart: { x: number; y: number };
    }
  | { kind: "resize"; id: string; handle: Handle; sx: number; sy: number; base: BoardElement }
  | { kind: "pen"; points: { x: number; y: number }[] }
  | {
      kind: "marquee";
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      additive: boolean;
    };

export function WhiteboardCanvas({
  boardId,
  displayName,
  readOnlyBackup,
}: {
  boardId: string;
  displayName: string;
  readOnlyBackup?: { checkpointRevision: number; snapshot: BoardSnapshot };
}) {
  const readOnly = !!readOnlyBackup;
  const {
    connected,
    revision,
    elements,
    cursors,
    sendOp,
    sendCursor,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useBoardWs(
    boardId,
    displayName,
    readOnlyBackup
      ? { readOnlySnapshot: readOnlyBackup.snapshot }
      : undefined,
  );
  const { t } = useI18n();

  const [backupPickerOpen, setBackupPickerOpen] = useState(false);
  const [backupEntries, setBackupEntries] = useState<
    { revision: number; savedAt: string }[]
  >([]);
  const [backupListState, setBackupListState] = useState<
    "idle" | "loading" | "error"
  >("idle");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [duplicateBusy, setDuplicateBusy] = useState(false);

  useEffect(() => {
    if (!backupPickerOpen || readOnly) return;
    setBackupListState("loading");
    let cancelled = false;
    void fetch(`/api/boards/${encodeURIComponent(boardId)}/backups`)
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<{ backups: { revision: number; savedAt: string }[] }>;
      })
      .then((data) => {
        if (!cancelled) {
          setBackupEntries(data.backups ?? []);
          setBackupListState("idle");
        }
      })
      .catch(() => {
        if (!cancelled) setBackupListState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [backupPickerOpen, boardId, readOnly]);

  const duplicateBoard = useCallback(async () => {
    if (readOnly || duplicateBusy) return;
    setDuplicateBusy(true);
    try {
      const r = await fetch(
        `/api/boards/${encodeURIComponent(boardId)}/duplicate`,
        { method: "POST" },
      );
      if (!r.ok) throw new Error(String(r.status));
      const data = (await r.json()) as { newBoardId?: string };
      if (!data.newBoardId || typeof data.newBoardId !== "string") {
        throw new Error("bad response");
      }
      location.href = `/board/${encodeURIComponent(data.newBoardId)}`;
    } catch {
      window.alert(t("backup.duplicateFailed"));
      setDuplicateBusy(false);
    }
  }, [boardId, duplicateBusy, readOnly, t]);

  const promoteThisBackup = useCallback(async () => {
    if (!readOnlyBackup || promoteBusy) return;
    if (!window.confirm(t("backup.promoteConfirm"))) return;
    setPromoteBusy(true);
    try {
      const r = await fetch(
        `/api/boards/${encodeURIComponent(boardId)}/promote-backup`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            revision: readOnlyBackup.checkpointRevision,
          }),
        },
      );
      if (!r.ok) throw new Error(String(r.status));
      location.href = `/board/${encodeURIComponent(boardId)}`;
    } catch {
      window.alert(t("backup.promoteFailed"));
      setPromoteBusy(false);
    }
  }, [boardId, promoteBusy, readOnlyBackup, t]);

  const postitColorOptions = useMemo(
    () =>
      POSTIT_COLOR_META.map((o) => ({
        value: o.value,
        label: t(o.labelKey),
      })),
    [t],
  );
  const textFontOptions = useMemo(
    () =>
      TEXT_FONT_META.map((o) => ({ value: o.value, label: t(o.labelKey) })),
    [t],
  );
  const textColorOptions = useMemo(
    () =>
      TEXT_COLOR_META.map((o) => ({ value: o.value, label: t(o.labelKey) })),
    [t],
  );
  const textPlacementHOptions = useMemo(
    () =>
      TEXT_PLACEMENT_H_META.map((o) => ({
        value: o.value,
        label: t(o.labelKey),
      })),
    [t],
  );
  const textPlacementVOptions = useMemo(
    () =>
      TEXT_PLACEMENT_V_META.map((o) => ({
        value: o.value,
        label: t(o.labelKey),
      })),
    [t],
  );

  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  /** Next z for new items; maxZOf(elementsRef) can be stale before optimistic add re-renders (two quick post-its → duplicate z). */
  const nextZRef = useRef(1);

  useEffect(() => {
    const m = maxZOf(elements);
    nextZRef.current = Math.max(nextZRef.current, m + 1);
  }, [elements]);

  const allocateZ = useCallback(() => {
    const z = nextZRef.current;
    nextZRef.current = z + 1;
    return z;
  }, []);

  const allocateZBlock = useCallback((n: number) => {
    const start = nextZRef.current;
    nextZRef.current += n;
    return start;
  }, []);

  const [tool, setTool] = useState<ToolKind>("select");
  const [snapEnabled, setSnapEnabled] = useState(() => {
    try {
      return localStorage.getItem(SNAP_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const snapEnabledRef = useRef(snapEnabled);
  snapEnabledRef.current = snapEnabled;

  const toggleSnapEnabled = useCallback(() => {
    setSnapEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SNAP_STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (readOnly) setTool("select");
  }, [readOnly]);

  const [rectRounded, setRectRounded] = useState(true);
  const [postitColor, setPostitColor] = useState(POSTIT_COLOR_META[0]!.value);
  const [rectFillColor, setRectFillColor] = useState("#1e2a3f");
  const [shapeStrokeColor, setShapeStrokeColor] = useState("#5b8cff");
  const [textFont, setTextFont] = useState(DEFAULT_TEXT_FONT);
  const [textSize, setTextSize] = useState(20);
  const [textColor, setTextColor] = useState("#e8eef7");
  const [textPlacementH, setTextPlacementH] = useState<TextPlacementH>("left");
  const [textPlacementV, setTextPlacementV] = useState<TextPlacementV>("middle");
  const [linkDraft, setLinkDraft] = useState("");
  const [view, setView] = useState<View>({ x: 80, y: 60, scale: 1 });
  const [viewportSize, setViewportSize] = useState({ w: 800, h: 600 });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  /** After a click-without-drag on a text-bearing item, second click on its field may focus (select tool). */
  const textEditArmedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const armed = textEditArmedIdRef.current;
    if (armed === null) return;
    if (selectedIds.length !== 1 || selectedIds[0] !== armed) {
      textEditArmedIdRef.current = null;
    }
  }, [selectedIds]);

  useEffect(() => {
    if (tool !== "select") {
      textEditArmedIdRef.current = null;
    }
  }, [tool]);

  const [spaceDown, setSpaceDown] = useState(false);
  const [resizePreview, setResizePreview] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [dragBox, setDragBox] = useState<{
    ids: string[];
    dx: number;
    dy: number;
  } | null>(null);
  const [creationBorderHoverId, setCreationBorderHoverId] = useState<string | null>(null);
  /** Until server patch lands, keep flushed move/resize geometry to avoid a flash at old x,y,w,h. */
  const [optimisticLayoutById, setOptimisticLayoutById] = useState<Record<string, LayoutBox>>({});
  const [marqueeBox, setMarqueeBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const layoutSnapRef = useRef({
    resizePreview: null as typeof resizePreview,
    dragBox: null as typeof dragBox,
    optimisticLayoutById: {} as Record<string, LayoutBox>,
  });
  layoutSnapRef.current = { resizePreview, dragBox, optimisticLayoutById };

  const modeRef = useRef<Mode | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  /** Last pointer position in world space on the canvas; used as paste anchor when source items are gone. */
  const pastePointerWorldRef = useRef<{ x: number; y: number } | null>(null);
  const creationBorderHoverRef = useRef<string | null>(null);
  const pendingMoves = useRef<Record<string, { x: number; y: number }>>({});
  const pendingResize = useRef<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const textTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [toolDockPrefs, setToolDockPrefs] = useState<ToolDockPrefsV1>(() =>
    loadToolDockPrefs(),
  );
  const toolDockRef = useRef<HTMLElement | null>(null);
  const toolDockDragRef = useRef<{ ox: number; oy: number } | null>(null);

  useEffect(() => {
    saveToolDockPrefs(toolDockPrefs);
  }, [toolDockPrefs]);

  useLayoutEffect(() => {
    let ro: ResizeObserver | null = null;
    let raf = 0;
    let tries = 0;
    const attach = () => {
      const vp = viewportRef.current;
      if (!vp) {
        if (tries++ < 48) raf = requestAnimationFrame(attach);
        return;
      }
      const apply = () => {
        const r = vp.getBoundingClientRect();
        setViewportSize({
          w: Math.max(1, r.width),
          h: Math.max(1, r.height),
        });
      };
      apply();
      ro = new ResizeObserver(apply);
      ro.observe(vp);
    };
    attach();
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    if (!toolDockPrefs.floating) return;
    const el = toolDockRef.current;
    if (!el) return;
    setToolDockPrefs((p) => {
      const { x, y } = clampToolDockPosition(
        p.x,
        p.y,
        el.offsetWidth,
        el.offsetHeight,
        window.innerWidth,
        window.innerHeight,
      );
      return x === p.x && y === p.y ? p : { ...p, x, y };
    });
  }, [toolDockPrefs.floating]);

  useEffect(() => {
    if (!toolDockPrefs.floating) return;
    const onResize = () => {
      const el = toolDockRef.current;
      if (!el) return;
      setToolDockPrefs((p) => {
        const { x, y } = clampToolDockPosition(
          p.x,
          p.y,
          el.offsetWidth,
          el.offsetHeight,
          window.innerWidth,
          window.innerHeight,
        );
        return x === p.x && y === p.y ? p : { ...p, x, y };
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [toolDockPrefs.floating]);

  const dockToolPanelLeft = useCallback(() => {
    setToolDockPrefs((p) => ({ ...p, floating: false }));
  }, []);

  const onToolDockHandlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const el = toolDockRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setToolDockPrefs((prev) => {
        const x = prev.floating ? prev.x : rect.left;
        const y = prev.floating ? prev.y : rect.top;
        toolDockDragRef.current = { ox: e.clientX - x, oy: e.clientY - y };
        return { ...prev, v: 1, floating: true, x, y };
      });
      const target = e.currentTarget as HTMLElement;
      const onMove = (ev: PointerEvent) => {
        const drag = toolDockDragRef.current;
        const node = toolDockRef.current;
        if (!drag || !node) return;
        const pos = clampToolDockPosition(
          ev.clientX - drag.ox,
          ev.clientY - drag.oy,
          node.offsetWidth,
          node.offsetHeight,
          window.innerWidth,
          window.innerHeight,
        );
        setToolDockPrefs((p) => ({ ...p, floating: true, x: pos.x, y: pos.y }));
      };
      const onUp = () => {
        toolDockDragRef.current = null;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        try {
          target.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const sorted = useMemo(
    () => [...elements].sort((a, b) => a.z - b.z),
    [elements],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedElements = useMemo(
    () => elements.filter((e) => selectedSet.has(e.id)),
    [elements, selectedSet],
  );

  const selectionHasLocked = useMemo(
    () =>
      selectedIds.some((id) => isBoardElementLocked(elements.find((e) => e.id === id))),
    [selectedIds, elements],
  );

  const linkTargetLocked = useMemo(() => {
    for (const id of selectedIds) {
      const n = elements.find((e) => e.id === id);
      if (n?.type === "postit" || n?.type === "image" || n?.type === "rect") return !!n.locked;
    }
    return false;
  }, [selectedIds, elements]);

  const toggleRectRounded = useCallback(() => {
    setRectRounded((r) => {
      const next = !r;
      for (const id of selectedIds) {
        const node = elementsRef.current.find((x) => x.id === id);
        if (node?.type === "rect" && !node.locked) {
          sendOp({ kind: "update", id, patch: { borderRadius: next ? 14 : 0 } });
        }
      }
      return next;
    });
  }, [selectedIds, sendOp]);

  const selectionHasTypography = useMemo(
    () =>
      elements.some(
        (e) =>
          selectedIds.includes(e.id) &&
          (e.type === "text" || e.type === "rect" || e.type === "postit"),
      ),
    [elements, selectedIds],
  );

  const selectionHasRect = useMemo(
    () => selectedElements.some((e) => e.type === "rect"),
    [selectedElements],
  );
  const selectionHasPostit = useMemo(
    () => selectedElements.some((e) => e.type === "postit"),
    [selectedElements],
  );
  const selectionHasPen = useMemo(
    () => selectedElements.some((e) => e.type === "pen"),
    [selectedElements],
  );
  const showLinkRow = useMemo(
    () =>
      selectedElements.some(
        (e) =>
          e.type === "postit" || e.type === "image" || e.type === "rect",
      ),
    [selectedElements],
  );

  const showRectCorners = tool === "rect" || selectionHasRect;
  const showRectFillColor = selectionHasRect;
  const showShapeStrokeColor = selectionHasRect && selectionHasPen;
  const showStickyColor = tool === "postit" || selectionHasPostit;
  const showTypoToolbar =
    selectionHasTypography ||
    (selectedIds.length === 0 &&
      (tool === "text" || tool === "rect" || tool === "postit"));
  const showLayerControls = selectedIds.length > 0;

  const attributesBarHasContent =
    !readOnly &&
    (showRectCorners ||
      showRectFillColor ||
      showShapeStrokeColor ||
      showStickyColor ||
      showTypoToolbar ||
      showLinkRow ||
      showLayerControls);

  const rectFillApplyDisabled = !selectedElements.some(
    (e) => e.type === "rect" && !e.locked,
  );
  const shapeStrokeApplyDisabled = !selectedElements.some(
    (e) => (e.type === "rect" || e.type === "pen") && !e.locked,
  );

  const attrBarRef = useRef<HTMLDivElement | null>(null);
  const [attrSubPanel, setAttrSubPanel] = useState<
    "font" | "placement" | "layer" | null
  >(null);
  const [attrBarStyle, setAttrBarStyle] = useState<{
    left: number;
    top: number;
    transform: string;
  }>({ left: 0, top: 0, transform: "none" });

  useEffect(() => {
    if (readOnly) setAttrSubPanel(null);
  }, [readOnly]);

  useEffect(() => {
    if (selectedIds.length === 0) setAttrSubPanel(null);
  }, [selectedIds]);

  useLayoutEffect(() => {
    if (!attributesBarHasContent) return;

    const MARGIN = 10;
    const GAP_ABOVE = 8;

    const update = () => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const v = viewRef.current;

      if (selectedIds.length === 0) {
        setAttrBarStyle({
          left: rect.left + MARGIN,
          top: rect.top + MARGIN,
          transform: "none",
        });
        return;
      }

      let minY = Infinity;
      let minX = Infinity;
      let maxX = -Infinity;
      for (const id of selectedIds) {
        const raw = elements.find((e) => e.id === id);
        if (!raw) continue;
        const disp = displayEl(raw, resizePreview, dragBox, optimisticLayoutById);
        minY = Math.min(minY, disp.y);
        minX = Math.min(minX, disp.x);
        maxX = Math.max(maxX, disp.x + disp.w);
      }

      if (!Number.isFinite(minY)) {
        setAttrBarStyle({
          left: rect.left + MARGIN,
          top: rect.top + MARGIN,
          transform: "none",
        });
        return;
      }

      const centerWorldX = (minX + maxX) / 2;
      const leftPx = rect.left + v.x + centerWorldX * v.scale;
      const topPx = rect.top + v.y + minY * v.scale - GAP_ABOVE;

      const bar = attrBarRef.current;
      const halfW = (bar?.offsetWidth ?? 280) / 2;
      const clampedLeft = Math.max(
        rect.left + MARGIN + halfW,
        Math.min(rect.right - MARGIN - halfW, leftPx),
      );

      setAttrBarStyle({
        left: clampedLeft,
        top: topPx,
        transform: "translate(-50%, -100%)",
      });
    };

    update();
    const raf = requestAnimationFrame(update);

    const ro = new ResizeObserver(update);
    if (viewportRef.current) ro.observe(viewportRef.current);
    if (attrBarRef.current) ro.observe(attrBarRef.current);

    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [
    attributesBarHasContent,
    selectedIds,
    elements,
    view.x,
    view.y,
    view.scale,
    resizePreview,
    dragBox,
    optimisticLayoutById,
    attrSubPanel,
  ]);

  useEffect(() => {
    if (tool === "select") {
      creationBorderHoverRef.current = null;
      setCreationBorderHoverId(null);
    }
  }, [tool]);

  useEffect(() => {
    setOptimisticLayoutById((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const id of ids) {
        const o = prev[id];
        const node = elements.find((e) => e.id === id);
        if (
          node &&
          node.x === o.x &&
          node.y === o.y &&
          node.w === o.w &&
          node.h === o.h
        ) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [elements]);

  useEffect(() => {
    let syncedTypography = false;
    for (const id of selectedIds) {
      const el = elementsRef.current.find((e) => e.id === id);
      if (el?.type === "text") {
        setTextFont(el.fontFamily ?? DEFAULT_TEXT_FONT);
        setTextSize(el.fontSize);
        setTextColor(el.color);
        setTextPlacementH(el.textPlacementH ?? "left");
        setTextPlacementV(el.textPlacementV ?? "middle");
        syncedTypography = true;
        break;
      }
    }
    if (!syncedTypography) {
      for (const id of selectedIds) {
        const el = elementsRef.current.find((e) => e.id === id);
        if (el?.type === "rect") {
          setTextFont(el.fontFamily ?? DEFAULT_TEXT_FONT);
          setTextSize(el.fontSize ?? 20);
          setTextColor(el.textColor ?? "#e8eef7");
          setTextPlacementH(el.textPlacementH ?? "left");
          setTextPlacementV(el.textPlacementV ?? "top");
          syncedTypography = true;
          break;
        }
      }
    }
    if (!syncedTypography) {
      for (const id of selectedIds) {
        const el = elementsRef.current.find((e) => e.id === id);
        if (el?.type === "postit") {
          setTextFont(el.fontFamily ?? DEFAULT_TEXT_FONT);
          setTextSize(el.fontSize ?? 16);
          setTextColor(el.textColor ?? "#111827");
          setTextPlacementH(el.textPlacementH ?? "left");
          setTextPlacementV(el.textPlacementV ?? "top");
          break;
        }
      }
    }
    for (const id of selectedIds) {
      const el = elementsRef.current.find((e) => e.id === id);
      if (el?.type === "postit") {
        setPostitColor(el.color);
        break;
      }
    }
    for (const id of selectedIds) {
      const el = elementsRef.current.find((e) => e.id === id);
      if (el?.type === "rect") {
        setRectRounded(el.borderRadius > 0);
        break;
      }
    }
    let hasRectSel = false;
    let hasPenSel = false;
    for (const id of selectedIds) {
      const el = elementsRef.current.find((e) => e.id === id);
      if (el?.type === "rect") hasRectSel = true;
      if (el?.type === "pen") hasPenSel = true;
    }
    if (hasRectSel) {
      for (const id of selectedIds) {
        const el = elementsRef.current.find((e) => e.id === id);
        if (el?.type === "rect") {
          setRectFillColor(el.fill);
          break;
        }
      }
    }
    if (hasRectSel && hasPenSel) {
      for (const id of selectedIds) {
        const el = elementsRef.current.find((e) => e.id === id);
        if (el?.type === "rect" || el?.type === "pen") {
          setShapeStrokeColor(el.stroke);
          break;
        }
      }
    }
  }, [selectedIds, elements]);

  useEffect(() => {
    for (const id of selectedIds) {
      const node = elementsRef.current.find((x) => x.id === id);
      if (node?.type === "postit" || node?.type === "image" || node?.type === "rect") {
        setLinkDraft(node.linkUrl?.trim() ?? "");
        return;
      }
    }
    setLinkDraft("");
  }, [selectedIds, elements]);

  const getPasteCenterWorld = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return { x: 0, y: 0 };
    const rect = vp.getBoundingClientRect();
    const v = viewRef.current;
    return {
      x: (rect.width / 2 - v.x) / v.scale,
      y: (rect.height / 2 - v.y) / v.scale,
    };
  }, []);

  const zoomToFit = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const bounds = boundsFromDisplayedElements(
      elements,
      resizePreview,
      dragBox,
      optimisticLayoutById,
    );
    if (!bounds) {
      setView({ x: 80, y: 60, scale: 1 });
      return;
    }
    setView(viewToFitBounds(w, h, bounds, ZOOM_FIT_PADDING_PX));
  }, [elements, resizePreview, dragBox, optimisticLayoutById]);

  const birdEyeLayout = useMemo(() => {
    const mapW = 156;
    const mapH = 110;
    const elBounds = boundsFromDisplayedElements(
      elements,
      resizePreview,
      dragBox,
      optimisticLayoutById,
    );
    const ov = overviewRectForBirdEye(elBounds, view, viewportSize.w, viewportSize.h);
    const ow = ov.maxX - ov.minX;
    const oh = ov.maxY - ov.minY;
    const toMini = (wx: number, wy: number, ww: number, wh: number) => ({
      left: ((wx - ov.minX) / ow) * mapW,
      top: ((wy - ov.minY) / oh) * mapH,
      width: Math.max(2, (ww / ow) * mapW),
      height: Math.max(2, (wh / oh) * mapH),
    });
    const items = elements.map((el) => {
      const d = displayEl(el, resizePreview, dragBox, optimisticLayoutById);
      return { id: el.id, ...toMini(d.x, d.y, d.w, d.h) };
    });
    const vL = -view.x / view.scale;
    const vT = -view.y / view.scale;
    const vw = viewportSize.w / view.scale;
    const vh = viewportSize.h / view.scale;
    const viewportMini = toMini(vL, vT, vw, vh);
    return { ov, items, viewportMini, mapW, mapH };
  }, [
    elements,
    resizePreview,
    dragBox,
    optimisticLayoutById,
    view,
    viewportSize.w,
    viewportSize.h,
  ]);

  const onBirdEyePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const { ov, mapW, mapH } = birdEyeLayout;
      const ow = ov.maxX - ov.minX;
      const oh = ov.maxY - ov.minY;
      const worldX = ov.minX + (lx / mapW) * ow;
      const worldY = ov.minY + (ly / mapH) * oh;
      const vp = viewportRef.current;
      const rw = vp ? Math.max(1, vp.getBoundingClientRect().width) : viewportSize.w;
      const rh = vp ? Math.max(1, vp.getBoundingClientRect().height) : viewportSize.h;
      setView((v) => ({
        ...v,
        x: rw / 2 - worldX * v.scale,
        y: rh / 2 - worldY * v.scale,
      }));
    },
    [birdEyeLayout, viewportSize.w, viewportSize.h],
  );

  const pasteElementsFromClipboard = useCallback(
    (parsed: ParsedBoardClipboard) => {
      const toPaste = parsed.elements;
      if (toPaste.length === 0) return;
      const anchor = resolvePasteBboxTopLeft({
        clipboardElements: toPaste,
        sourceIds: parsed.sourceIds,
        boardElements: elementsRef.current,
        pointerWorld: pastePointerWorldRef.current,
        viewportCenterWorld: getPasteCenterWorld(),
      });
      const clones = cloneElementsForPaste(
        toPaste,
        anchor.x,
        anchor.y,
        allocateZBlock(toPaste.length),
      );
      const ids: string[] = [];
      for (const c of clones) {
        sendOp({ kind: "add", element: c });
        ids.push(c.id);
      }
      setSelectedIds(ids);
    },
    [allocateZBlock, getPasteCenterWorld, sendOp],
  );

  const pasteImageFromFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const safe = safeImageSrc(dataUrl);
        if (!safe) return;
        const img = new Image();
        img.onload = () => {
          let w = img.naturalWidth;
          let h = img.naturalHeight;
          const maxDim = 720;
          if (w > maxDim || h > maxDim) {
            const s = maxDim / Math.max(w, h);
            w *= s;
            h *= s;
          }
          w = Math.max(MIN_SIZE, Math.round(w));
          h = Math.max(MIN_SIZE, Math.round(h));
          const center = pastePointerWorldRef.current ?? getPasteCenterWorld();
          const bx = center.x + PASTE_OFFSET;
          const by = center.y + PASTE_OFFSET;
          const id = crypto.randomUUID();
          const el: BoardElement = {
            id,
            type: "image",
            x: bx - w / 2,
            y: by - h / 2,
            w,
            h,
            z: allocateZ(),
            src: safe,
          };
          sendOp({ kind: "add", element: el });
          setSelectedIds([id]);
        };
        img.src = safe;
      };
      reader.readAsDataURL(file);
    },
    [allocateZ, getPasteCenterWorld, sendOp],
  );

  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => {
      if (isEditableClipboardTarget()) return;
      if (selectedIds.length === 0) return;
      const els: BoardElement[] = [];
      const sourceIds: string[] = [];
      for (const id of selectedIds) {
        const el = elementsRef.current.find((x) => x.id === id);
        if (el) {
          els.push(el);
          sourceIds.push(id);
        }
      }
      if (els.length === 0) return;
      e.preventDefault();
      const json = serializeBoardClipboardPayload(els, sourceIds);
      e.clipboardData?.setData(BOARD_CLIPBOARD_MIME, json);
      e.clipboardData?.setData("text/plain", json);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (readOnly) return;
      if (isEditableClipboardTarget()) return;
      const cd = e.clipboardData;
      if (!cd) return;
      const json = cd.getData(BOARD_CLIPBOARD_MIME) || cd.getData("text/plain");
      if (json.trim()) {
        const parsed = parseBoardClipboardPayload(json);
        if (parsed) {
          e.preventDefault();
          pasteElementsFromClipboard(parsed);
          return;
        }
      }
      const imgFile = pickImageFromDataTransfer(cd);
      if (imgFile) {
        e.preventDefault();
        void pasteImageFromFile(imgFile);
      }
    };
    window.addEventListener("copy", onCopy);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("copy", onCopy);
      window.removeEventListener("paste", onPaste);
    };
  }, [pasteElementsFromClipboard, pasteImageFromFile, readOnly, selectedIds]);

  const queueTextPatch = useCallback(
    (id: string, patch: Partial<BoardElement>) => {
      if (readOnly) return;
      const node = elementsRef.current.find((x) => x.id === id);
      if (node?.locked) return;
      const t = textTimers.current;
      clearTimeout(t[id]);
      t[id] = setTimeout(() => {
        sendOp({ kind: "update", id, patch });
        delete t[id];
      }, 240);
    },
    [readOnly, sendOp],
  );

  const flushMove = useCallback(() => {
    const batch = { ...pendingMoves.current };
    pendingMoves.current = {};
    if (Object.keys(batch).length === 0) return;
    setOptimisticLayoutById((prev) => {
      const next = { ...prev };
      for (const [id, pos] of Object.entries(batch)) {
        const node = elementsRef.current.find((x) => x.id === id);
        if (node) {
          next[id] = { x: pos.x, y: pos.y, w: node.w, h: node.h };
        }
      }
      return next;
    });
    for (const [id, pos] of Object.entries(batch)) {
      sendOp({ kind: "update", id, patch: { x: pos.x, y: pos.y } });
    }
  }, [sendOp]);

  const flushResize = useCallback(() => {
    const p = pendingResize.current;
    pendingResize.current = null;
    if (!p) return;
    setOptimisticLayoutById((prev) => ({
      ...prev,
      [p.id]: { x: p.x, y: p.y, w: p.w, h: p.h },
    }));
    sendOp({
      kind: "update",
      id: p.id,
      patch: { x: p.x, y: p.y, w: p.w, h: p.h },
    });
  }, [sendOp]);

  /** Only update pending geometry during drag; flush on pointer-up so undo sees one op per gesture. */
  const scheduleMove = useCallback((id: string, x: number, y: number) => {
    pendingMoves.current = { ...pendingMoves.current, [id]: { x, y } };
  }, []);

  const scheduleResize = useCallback(
    (id: string, x: number, y: number, w: number, h: number) => {
      pendingResize.current = { id, x, y, w, h };
    },
    [],
  );

  const toggleElementLock = useCallback((id: string) => {
    const node = elementsRef.current.find((e) => e.id === id);
    if (!node) return;
    sendOp({
      kind: "update",
      id,
      patch: { locked: !node.locked } as Partial<BoardElement>,
    });
  }, [sendOp]);

  /** If any selected item is unlocked, lock all; otherwise unlock all. */
  const toggleSelectionLock = useCallback(() => {
    if (selectedIds.length === 0) return;
    const anyUnlocked = selectedIds.some((id) => {
      const node = elementsRef.current.find((e) => e.id === id);
      return node && !node.locked;
    });
    const targetLocked = anyUnlocked;
    for (const id of selectedIds) {
      const node = elementsRef.current.find((e) => e.id === id);
      if (!node || !!node.locked === targetLocked) continue;
      sendOp({
        kind: "update",
        id,
        patch: { locked: targetLocked } as Partial<BoardElement>,
      });
    }
  }, [selectedIds, sendOp]);

  const selectionAnyUnlocked = useMemo(
    () =>
      selectedIds.some((id) => {
        const n = elements.find((e) => e.id === id);
        return !!n && !n.locked;
      }),
    [selectedIds, elements],
  );

  const bringForward = useCallback(() => {
    if (selectedIds.length === 0) return;
    if (
      selectedIds.some((id) =>
        isBoardElementLocked(elementsRef.current.find((e) => e.id === id)),
      )
    ) {
      return;
    }
    let z = maxZOf(elementsRef.current) + 1;
    const ordered = [...elementsRef.current]
      .filter((e) => selectedIds.includes(e.id))
      .sort((a, b) => a.z - b.z);
    for (const node of ordered) {
      sendOp({ kind: "update", id: node.id, patch: { z } });
      z++;
    }
  }, [selectedIds, sendOp]);

  const sendBackward = useCallback(() => {
    if (selectedIds.length === 0) return;
    if (
      selectedIds.some((id) =>
        isBoardElementLocked(elementsRef.current.find((e) => e.id === id)),
      )
    ) {
      return;
    }
    const minZ = elementsRef.current.length
      ? Math.min(...elementsRef.current.map((x) => x.z))
      : 0;
    const ordered = [...elementsRef.current]
      .filter((e) => selectedIds.includes(e.id))
      .sort((a, b) => a.z - b.z);
    ordered.forEach((node, i) => {
      sendOp({ kind: "update", id: node.id, patch: { z: minZ - 1 - i } });
    });
  }, [selectedIds, sendOp]);

  const alignOrDistributeSelection = useCallback(
    (kind: AlignDistributeKind) => {
      const minNeed =
        kind === "distributeH" || kind === "distributeV" ? 3 : 2;
      if (selectedIds.length < minNeed) return;
      if (
        selectedIds.some((id) =>
          isBoardElementLocked(elementsRef.current.find((e) => e.id === id)),
        )
      ) {
        return;
      }
      const items = collectSelectedLayout(elementsRef.current, selectedIds);
      if (items.length < minNeed) return;
      const pos = computeAlignDistributePositions(kind, items);
      const eps = 1e-6;
      for (const [id, p] of pos) {
        const node = elementsRef.current.find((e) => e.id === id);
        if (!node || node.locked) continue;
        if (
          Math.abs(node.x - p.x) < eps &&
          Math.abs(node.y - p.y) < eps
        ) {
          continue;
        }
        sendOp({ kind: "update", id, patch: { x: p.x, y: p.y } });
      }
    },
    [selectedIds, sendOp],
  );

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      /* ignore */
    }
  }, []);

  const startMoveGestureFromPointer = useCallback(
    (e: React.PointerEvent, el: BoardElement, nextSel: string[]) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
      const starts: Record<string, { x: number; y: number }> = {};
      for (const id of nextSel) {
        const node = elementsRef.current.find((x) => x.id === id);
        if (
          node &&
          (node.type === "rect" ||
            node.type === "postit" ||
            node.type === "text" ||
            node.type === "pen" ||
            node.type === "image")
        ) {
          const o = optimisticLayoutById[id];
          starts[id] = { x: o?.x ?? node.x, y: o?.y ?? node.y };
        }
      }
      modeRef.current = {
        kind: "move",
        primaryId: el.id,
        ox: w.x - el.x,
        oy: w.y - el.y,
        primaryStart: { x: el.x, y: el.y },
        starts,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [optimisticLayoutById],
  );

  const beginPendingMoveFromPointer = useCallback(
    (e: React.PointerEvent, el: BoardElement, nextSel: string[]) => {
      if (readOnly) return;
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
      const starts: Record<string, { x: number; y: number }> = {};
      for (const id of nextSel) {
        const node = elementsRef.current.find((x) => x.id === id);
        if (
          node &&
          (node.type === "rect" ||
            node.type === "postit" ||
            node.type === "text" ||
            node.type === "pen" ||
            node.type === "image")
        ) {
          const o = optimisticLayoutById[id];
          starts[id] = { x: o?.x ?? node.x, y: o?.y ?? node.y };
        }
      }
      modeRef.current = {
        kind: "pendingMove",
        primaryId: el.id,
        ox: w.x - el.x,
        oy: w.y - el.y,
        primaryStart: { x: el.x, y: el.y },
        starts,
        pointerClientX: e.clientX,
        pointerClientY: e.clientY,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [optimisticLayoutById, readOnly],
  );

  const beginSelectDragFromPointer = useCallback(
    (e: React.PointerEvent, el: BoardElement, nextSel: string[]) => {
      setSelectedIds(nextSel);
      if (!nextSel.includes(el.id)) return;
      if (readOnly) return;

      const anyLocked = nextSel.some((id) =>
        isBoardElementLocked(elementsRef.current.find((x) => x.id === id)),
      );
      if (anyLocked) return;

      startMoveGestureFromPointer(e, el, nextSel);
    },
    [readOnly, startMoveGestureFromPointer],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const textField = isTextFieldTarget(e.target);

      if (readOnly) {
        if (e.code === "Space") {
          const t = e.target as HTMLElement | null;
          if (
            t &&
            (textField ||
              t.closest("button, a, [role='button']"))
          ) {
            return;
          }
          e.preventDefault();
          setSpaceDown(true);
        }
        return;
      }

      if (e.code === "Space") {
        const t = e.target as HTMLElement | null;
        if (
          t &&
          (textField ||
            t.closest("button, a, [role='button']"))
        ) {
          return;
        }
        e.preventDefault();
        setSpaceDown(true);
        return;
      }

      if (textField) return;

      const mod = e.metaKey || e.ctrlKey;

      if (mod && (e.key === "a" || e.key === "A")) {
        e.preventDefault();
        setTool("select");
        setSelectedIds(elementsRef.current.map((el) => el.id));
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        for (const id of selectedIds) {
          sendOp({ kind: "delete", id });
        }
        setSelectedIds([]);
        return;
      }

      /* Capture-phase listener + stopPropagation so Safari does not steal ⌘Z / redo. */
      if (mod && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && (e.key === "y" || e.key === "Y")) {
        e.preventDefault();
        e.stopPropagation();
        redo();
        return;
      }

      if (mod && e.shiftKey && e.code === "KeyL") {
        e.preventDefault();
        void copyLink();
        return;
      }

      if (mod && e.code === "BracketRight") {
        if (selectedIds.length === 0) return;
        e.preventDefault();
        bringForward();
        return;
      }
      if (mod && e.code === "BracketLeft") {
        if (selectedIds.length === 0) return;
        e.preventDefault();
        sendBackward();
        return;
      }

      if (e.code === "Escape") {
        e.preventDefault();
        setTool("select");
        return;
      }

      if (!mod && !e.altKey && !e.repeat) {
        switch (e.code) {
          case "KeyV":
          case "Digit1":
          case "Numpad1":
            e.preventDefault();
            setTool("select");
            return;
          case "KeyN":
          case "Digit2":
          case "Numpad2":
            e.preventDefault();
            setTool("postit");
            return;
          case "KeyR":
          case "Digit3":
          case "Numpad3":
            e.preventDefault();
            setTool("rect");
            return;
          case "KeyT":
          case "Digit4":
          case "Numpad4":
            e.preventDefault();
            setTool("text");
            return;
          case "KeyP":
          case "Digit5":
          case "Numpad5":
            e.preventDefault();
            setTool("pen");
            return;
          case "KeyO":
            e.preventDefault();
            toggleRectRounded();
            return;
          default:
            break;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    const keyOpts = { capture: true };
    window.addEventListener("keydown", onKeyDown, keyOpts);
    window.addEventListener("keyup", onKeyUp, keyOpts);
    return () => {
      window.removeEventListener("keydown", onKeyDown, keyOpts);
      window.removeEventListener("keyup", onKeyUp, keyOpts);
    };
  }, [
    selectedIds,
    sendOp,
    setTool,
    undo,
    redo,
    bringForward,
    sendBackward,
    copyLink,
    toggleRectRounded,
    readOnly,
  ]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const vp = viewportRef.current;
      let m = modeRef.current;
      if (!vp || !m) return;
      const rect = vp.getBoundingClientRect();
      const v = viewRef.current;
      if (m.kind === "pan") {
        const dx = e.clientX - m.sx;
        const dy = e.clientY - m.sy;
        setView({ ...v, x: m.vx + dx, y: m.vy + dy });
        return;
      }
      if (m.kind === "pendingMove") {
        const dx = e.clientX - m.pointerClientX;
        const dy = e.clientY - m.pointerClientY;
        if (Math.hypot(dx, dy) < 4) return;
        const promoted = {
          kind: "move" as const,
          primaryId: m.primaryId,
          ox: m.ox,
          oy: m.oy,
          starts: m.starts,
          primaryStart: m.primaryStart,
        };
        modeRef.current = promoted;
        m = promoted;
      }
      const w = clientToWorld(e.clientX, e.clientY, rect, v);
      if (m.kind === "move") {
        const npx = w.x - m.ox;
        const npy = w.y - m.oy;
        let dx = npx - m.primaryStart.x;
        let dy = npy - m.primaryStart.y;
        if (snapEnabledRef.current) {
          const pst = m.starts[m.primaryId];
          if (pst) {
            const tx = snapScalarToGrid(pst.x + dx);
            const ty = snapScalarToGrid(pst.y + dy);
            dx = tx - pst.x;
            dy = ty - pst.y;
          }
        }
        const ids = Object.keys(m.starts);
        setDragBox({ ids, dx, dy });
        for (const [id, st] of Object.entries(m.starts)) {
          scheduleMove(id, st.x + dx, st.y + dy);
        }
        return;
      }
      if (m.kind === "resize") {
        const dx = w.x - m.sx;
        const dy = w.y - m.sy;
        const base =
          m.base.type === "rect" ||
          m.base.type === "postit" ||
          m.base.type === "text" ||
          m.base.type === "pen" ||
          m.base.type === "image"
            ? {
                x: m.base.x,
                y: m.base.y,
                w: m.base.w,
                h: m.base.h,
              }
            : { x: 0, y: 0, w: 0, h: 0 };
        const g = applyResize(m.handle, base, dx, dy);
        const snapped = snapEnabledRef.current
          ? snapResizeBoxToGrid(g.x, g.y, g.w, g.h)
          : g;
        setResizePreview({
          id: m.id,
          x: snapped.x,
          y: snapped.y,
          w: snapped.w,
          h: snapped.h,
        });
        scheduleResize(m.id, snapped.x, snapped.y, snapped.w, snapped.h);
        return;
      }
      if (m.kind === "pen") {
        m.points.push(w);
      }
      if (m.kind === "marquee") {
        m.x1 = w.x;
        m.y1 = w.y;
        const x = Math.min(m.x0, m.x1);
        const y = Math.min(m.y0, m.y1);
        const rw = Math.abs(m.x1 - m.x0);
        const rh = Math.abs(m.y1 - m.y0);
        setMarqueeBox({ x, y, w: rw, h: rh });
      }
    };
    const onUp = () => {
      const m = modeRef.current;
      modeRef.current = null;
      setMarqueeBox(null);

      if (m?.kind === "pendingMove") {
        const sid = selectedIdsRef.current;
        const node = elementsRef.current.find((x) => x.id === m.primaryId);
        if (
          node &&
          !node.locked &&
          (node.type === "text" ||
            node.type === "postit" ||
            node.type === "rect") &&
          sid.length === 1 &&
          sid[0] === m.primaryId
        ) {
          textEditArmedIdRef.current = m.primaryId;
        }
        return;
      }

      if (m?.kind === "marquee") {
        const x1 = Math.min(m.x0, m.x1);
        const y1 = Math.min(m.y0, m.y1);
        const rw = Math.abs(m.x1 - m.x0);
        const rh = Math.abs(m.y1 - m.y0);
        const minDrag = 4 / viewRef.current.scale;
        if (rw < minDrag && rh < minDrag) {
          if (!m.additive) setSelectedIds([]);
        } else {
          const snap = layoutSnapRef.current;
          const hits = elementsRef.current
            .filter((el) => {
              const d = displayEl(
                el,
                snap.resizePreview,
                snap.dragBox,
                snap.optimisticLayoutById,
              );
              return rectsIntersect(x1, y1, rw, rh, d.x, d.y, d.w, d.h);
            })
            .map((el) => el.id);
          if (m.additive) {
            setSelectedIds((prev) => [...new Set([...prev, ...hits])]);
          } else {
            setSelectedIds(hits);
          }
        }
        return;
      }

      flushMove();
      flushResize();
      setResizePreview(null);
      setDragBox(null);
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
          z: allocateZ(),
          stroke: shapeStrokeColor,
          strokeWidth: 3,
          points: norm,
        };
        sendOp({ kind: "add", element: el });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [
    allocateZ,
    flushMove,
    flushResize,
    scheduleMove,
    scheduleResize,
    sendOp,
    shapeStrokeColor,
  ]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const v = viewRef.current;
      let dx = e.deltaX;
      let dy = e.deltaY;
      if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) {
        dx *= 16;
        dy *= 16;
      } else if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
        dx *= rect.width;
        dy *= rect.height;
      }
      /* Pinch-to-zoom and Ctrl+wheel: zoom toward cursor (Chromium sets ctrlKey for trackpad pinch). */
      if (e.ctrlKey) {
        const wx = (mx - v.x) / v.scale;
        const wy = (my - v.y) / v.scale;
        const delta = dy;
        const factor = delta < 0 ? WHEEL_ZOOM_STEP : 1 / WHEEL_ZOOM_STEP;
        const ns = clampScale(v.scale * factor);
        setView({ x: mx - wx * ns, y: my - wy * ns, scale: ns });
        return;
      }
      /* Two-finger scroll (trackpad) and plain mouse wheel: pan. */
      setView((prev) => ({
        ...prev,
        x: prev.x - dx,
        y: prev.y - dy,
      }));
    };
    vp.addEventListener("wheel", onWheelNative, { passive: false });
    return () => vp.removeEventListener("wheel", onWheelNative);
  }, []);

  const onViewportDown = (e: React.PointerEvent) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const w = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    pastePointerWorldRef.current = w;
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
    if (tool === "select") {
      e.preventDefault();
      modeRef.current = {
        kind: "marquee",
        x0: w.x,
        y0: w.y,
        x1: w.x,
        y1: w.y,
        additive: e.shiftKey || e.metaKey || e.ctrlKey,
      };
      setMarqueeBox({ x: w.x, y: w.y, w: 0, h: 0 });
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    const z = allocateZ();
    if (tool === "rect") {
      const id = crypto.randomUUID();
      sendOp({
        kind: "add",
        element: {
          id,
          type: "rect",
          x: w.x - 100,
          y: w.y - 60,
          w: 200,
          h: 120,
          z,
          fill: rectFillColor,
          stroke: shapeStrokeColor,
          strokeWidth: 2,
          borderRadius: rectRounded ? 14 : 0,
          content: "",
          fontSize: textSize,
          fontFamily: textFont,
          textColor: textColor,
          textPlacementH,
          textPlacementV,
        },
      });
      setSelectedIds([id]);
      return;
    }
    if (tool === "postit") {
      sendOp({
        kind: "add",
        element: {
          id: crypto.randomUUID(),
          type: "postit",
          /* Top-left at pointer (not centered); matches common sticky UX. */
          x: w.x,
          y: w.y,
          w: 180,
          h: 140,
          z,
          text: t("defaults.note"),
          color: postitColor,
          fontSize: textSize,
          fontFamily: textFont,
          /* Dark ink: toolbar text color is often "Light" for board labels and is illegible on pastel stickies. */
          textColor: "#111827",
          textPlacementH: "left",
          textPlacementV: "top",
        },
      });
      return;
    }
    if (tool === "text") {
      const id = crypto.randomUUID();
      sendOp({
        kind: "add",
        element: {
          id,
          type: "text",
          x: w.x - 80,
          y: w.y - 20,
          w: 220,
          h: 48,
          z,
          content: t("defaults.label"),
          fontSize: textSize,
          color: textColor,
          fontFamily: textFont,
          textPlacementH,
          textPlacementV,
        },
      });
      setSelectedIds([id]);
      return;
    }
    if (tool === "pen") {
      modeRef.current = { kind: "pen", points: [w] };
      vp.setPointerCapture(e.pointerId);
    }
  };

  const onElementDown = (e: React.PointerEvent, el: BoardElement) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const pw = clientToWorld(e.clientX, e.clientY, rect, viewRef.current);
    pastePointerWorldRef.current = pw;

    if (tool === "select") {
      e.stopPropagation();
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      let nextSel: string[];
      if (additive) {
        const s = new Set(selectedIds);
        if (s.has(el.id)) s.delete(el.id);
        else s.add(el.id);
        nextSel = [...s];
      } else {
        nextSel = [el.id];
      }
      setSelectedIds(nextSel);
      if (!nextSel.includes(el.id)) return;

      const anyLocked = nextSel.some((id) =>
        isBoardElementLocked(elementsRef.current.find((x) => x.id === id)),
      );
      if (anyLocked) return;

      const t = e.target as HTMLElement;
      const hitInnerEditor =
        (el.type === "text" && t.tagName === "INPUT") ||
        (el.type === "postit" && t.tagName === "TEXTAREA") ||
        (el.type === "rect" && t.tagName === "TEXTAREA");
      if (hitInnerEditor) {
        const allowFocus =
          nextSel.length === 1 &&
          nextSel[0] === el.id &&
          textEditArmedIdRef.current === el.id;
        if (allowFocus) {
          textEditArmedIdRef.current = null;
          return;
        }
        e.preventDefault();
      }

      beginPendingMoveFromPointer(e, el, nextSel);
      return;
    }

    if (isCreationTool(tool)) {
      e.stopPropagation();
      const band = CREATION_BORDER_PX / viewRef.current.scale;
      const region = hitElementBorderRegion(pw.x, pw.y, el, band);
      if (region === "inside") return;
      if (region === "border") {
        const additive = e.shiftKey || e.metaKey || e.ctrlKey;
        let nextSel: string[];
        if (additive) {
          const s = new Set(selectedIds);
          if (s.has(el.id)) s.delete(el.id);
          else s.add(el.id);
          nextSel = [...s];
        } else {
          nextSel = [el.id];
        }
        beginSelectDragFromPointer(e, el, nextSel);
      }
    }
  };

  const onHandleDown = (e: React.PointerEvent, el: BoardElement, h: Handle) => {
    if (readOnly || el.locked) return;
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
    const v = viewRef.current;
    const w = clientToWorld(e.clientX, e.clientY, rect, v);
    pastePointerWorldRef.current = w;
    sendCursor(w.x, w.y);

    if (!isCreationTool(tool)) {
      if (creationBorderHoverRef.current !== null) {
        creationBorderHoverRef.current = null;
        setCreationBorderHoverId(null);
      }
      return;
    }
    const band = CREATION_BORDER_PX / v.scale;
    const topFirst = [...elementsRef.current].sort((a, b) => b.z - a.z);
    let hid: string | null = null;
    for (const el of topFirst) {
      const r = hitElementBorderRegion(w.x, w.y, el, band);
      if (r === "outside") continue;
      if (r === "border") {
        hid = el.id;
        break;
      }
      break;
    }
    if (hid !== creationBorderHoverRef.current) {
      creationBorderHoverRef.current = hid;
      setCreationBorderHoverId(hid);
    }
  };

  const onViewportPointerLeave = () => {
    creationBorderHoverRef.current = null;
    setCreationBorderHoverId(null);
  };

  const toolDockFloating = toolDockPrefs.floating;

  return (
    <div
      className={
        "boardRoot" +
        (toolDockFloating ? " boardRootToolDockFloat" : "") +
        (readOnlyBackup ? " boardRootReadOnlyBackup" : "")
      }
    >
      {readOnlyBackup && (
        <div
          className="backupReadOnlyBar"
          role="region"
          aria-label={t("backup.readOnlyBarAria")}
        >
          <span className="backupReadOnlyBarMsg">
            {t("backup.readOnlyBanner", {
              rev: readOnlyBackup.checkpointRevision,
            })}
          </span>
          <div className="backupReadOnlyBarActions">
            <button
              type="button"
              className={
                "btn primary backupPromoteIconBtn" +
                (promoteBusy ? " backupPromoteIconBtnBusy" : "")
              }
              title={t("backup.promoteTitle")}
              aria-label={t("backup.promoteTitle")}
              aria-busy={promoteBusy}
              disabled={promoteBusy}
              onClick={() => void promoteThisBackup()}
            >
              {promoteBusy ? <IconPromoteBusySpinner /> : <IconRestoreToLive />}
            </button>
            <a
              className="btn backupBackLink"
              href={`/board/${encodeURIComponent(boardId)}`}
            >
              {t("backup.backToLive")}
            </a>
          </div>
        </div>
      )}
      <aside
        ref={toolDockRef}
        className={"toolDock" + (toolDockFloating ? " toolDockFloating" : "")}
        aria-label={t("dock.boardToolsAria")}
        style={
          toolDockFloating
            ? {
                left: toolDockPrefs.x,
                top: toolDockPrefs.y,
                right: "auto",
                bottom: "auto",
              }
            : undefined
        }
      >
        <div
          className="toolDockHandle"
          title={t("dock.dragHandleAria")}
          onPointerDown={onToolDockHandlePointerDown}
        >
          <span className="toolDockGrip" aria-hidden={true} />
          {toolDockFloating && (
            <button
              type="button"
              className="toolDockDockBtn"
              title={t("dock.dockTitle")}
              aria-label={t("dock.dockTitle")}
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={dockToolPanelLeft}
            >
              <IconDockLeft />
            </button>
          )}
        </div>
        {readOnly ? (
          <>
            <div className="toolDockSection">
              <div className="toolDockSectionHead">{t("backup.section")}</div>
              <div className="toolDockSectionBody toolDockHistoryButtons">
                <a
                  className="toolBtn toolDockToolBtn"
                  href={`/board/${encodeURIComponent(boardId)}`}
                  title={t("backup.backToLiveTitle")}
                >
                  {t("backup.backToLive")}
                </a>
                <button
                  type="button"
                  className="toolBtn toolDockToolBtn"
                  title={t("view.zoomToFitTitle")}
                  aria-label={t("view.zoomToFit")}
                  onClick={zoomToFit}
                >
                  <IconZoomFit />
                </button>
              </div>
            </div>
            <div className="toolDockSection toolDockLang">
              <LanguageSwitcher compact />
            </div>
          </>
        ) : (
          <>
            <div className="toolDockSection">
              <div className="toolDockSectionHead">{t("dock.tools")}</div>
              <div className="toolDockSectionBody">
                {TOOL_DOCK_DEFS.map(({ id, labelKey, hintKey, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={
                      "toolBtn toolDockToolBtn" + (tool === id ? " active" : "")
                    }
                    title={t(hintKey)}
                    aria-label={t(labelKey)}
                    onClick={() => setTool(id)}
                  >
                    <Icon />
                  </button>
                ))}
                <button
                  type="button"
                  className={
                    "toolBtn toolDockToolBtn" + (snapEnabled ? " active" : "")
                  }
                  title={t("snap.hint")}
                  aria-label={t("snap.label")}
                  aria-pressed={snapEnabled}
                  onClick={toggleSnapEnabled}
                >
                  <IconSnap />
                </button>
                <button
                  type="button"
                  className="toolBtn toolDockToolBtn"
                  title={t("view.zoomToFitTitle")}
                  aria-label={t("view.zoomToFit")}
                  onClick={zoomToFit}
                >
                  <IconZoomFit />
                </button>
              </div>
            </div>
            <div className="toolDockSection">
              <div className="toolDockSectionHead">{t("backup.section")}</div>
              <div className="toolDockSectionBody">
                <button
                  type="button"
                  className="toolBtn toolDockToolBtn toolDockBoardBtn"
                  title={t("backup.openPickerTitle")}
                  aria-label={t("backup.openPickerTitle")}
                  onClick={() => setBackupPickerOpen(true)}
                >
                  <IconBackupHistory />
                  <span className="toolDockBoardBtnLabel">{t("backup.openPicker")}</span>
                </button>
                <button
                  type="button"
                  className={
                    "toolBtn toolDockToolBtn" +
                    (duplicateBusy ? " toolDockToolBtnBusy" : "")
                  }
                  title={t("backup.duplicateBoardTitle")}
                  aria-label={t("backup.duplicateBoardTitle")}
                  aria-busy={duplicateBusy}
                  disabled={!connected || duplicateBusy}
                  onClick={() => void duplicateBoard()}
                >
                  {duplicateBusy ? (
                    <IconPromoteBusySpinner />
                  ) : (
                    <IconDuplicateBoard />
                  )}
                </button>
              </div>
            </div>
            <div className="toolDockSection toolDockLang">
              <LanguageSwitcher compact />
            </div>
            <div className="toolDockSection toolDockHistory">
              <div className="toolDockSectionHead">{t("dock.history")}</div>
              <div className="toolDockSectionBody toolDockHistoryButtons">
                <button
                  type="button"
                  className="toolBtn toolBtnIcon"
                  title={t("history.undoTitle")}
                  aria-label={t("history.undo")}
                  onClick={undo}
                  disabled={!canUndo || !connected}
                >
                  <IconUndo />
                </button>
                <button
                  type="button"
                  className="toolBtn toolBtnIcon"
                  title={t("history.redoTitle")}
                  aria-label={t("history.redo")}
                  onClick={redo}
                  disabled={!canRedo || !connected}
                >
                  <IconRedo />
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
      {backupPickerOpen && !readOnly && (
        <div
          className="backupModalBackdrop"
          role="presentation"
          onPointerDown={() => setBackupPickerOpen(false)}
        >
          <div
            className="backupModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="backup-modal-title"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="backupModalHead">
              <h2 id="backup-modal-title" className="backupModalTitle">
                {t("backup.modalTitle")}
              </h2>
              <button
                type="button"
                className="toolBtn backupModalClose"
                aria-label={t("backup.close")}
                onClick={() => setBackupPickerOpen(false)}
              >
                ×
              </button>
            </div>
            {backupListState === "loading" && (
              <p className="muted">{t("backup.listLoading")}</p>
            )}
            {backupListState === "error" && (
              <p className="backupModalError">{t("backup.listFailed")}</p>
            )}
            {backupListState === "idle" && backupEntries.length === 0 && (
              <p className="muted">{t("backup.empty")}</p>
            )}
            {backupListState === "idle" && backupEntries.length > 0 && (
              <ul className="backupModalList">
                {backupEntries.map((b) => (
                  <li key={b.revision}>
                    <a
                      className="backupModalLink"
                      href={`/board/${encodeURIComponent(boardId)}/backup/${b.revision}`}
                    >
                      {t("backup.openRev", { rev: b.revision })}
                    </a>
                    {b.savedAt ? (
                      <span className="backupModalDate muted">
                        {new Date(b.savedAt).toLocaleString()}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {attributesBarHasContent && (
        <div
          ref={attrBarRef}
          className="attributesBar"
          role="toolbar"
          aria-label={t("dock.attrsAria")}
          style={{
            left: attrBarStyle.left,
            top: attrBarStyle.top,
            transform: attrBarStyle.transform,
          }}
        >
          <div className="toolbarSections">
            <div className="toolbarSection attrToolbarSection">
              <div className="attrToolbarMain">
                <div className="attrToolbarMainBody">
                  {showRectCorners && (
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("rect.corners")}
                        <button
                          type="button"
                          className={"toolBtn" + (rectRounded ? " active" : "")}
                          onClick={toggleRectRounded}
                          title={t("rect.roundedTitle")}
                        >
                          {t("rect.rounded")}
                        </button>
                      </label>
                    </div>
                  )}
                  {showRectFillColor && (
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("rect.fillColor")}
                        <select
                          className="toolbarSelect"
                          value={rectFillColor}
                          disabled={rectFillApplyDisabled}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRectFillColor(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find((x) => x.id === id);
                              if (node?.type === "rect" && !node.locked) {
                                sendOp({ kind: "update", id, patch: { fill: v } });
                              }
                            }
                          }}
                        >
                          {!TEXT_COLOR_META.some((o) => o.value === rectFillColor) && (
                            <option value={rectFillColor}>{t("typo.current")}</option>
                          )}
                          {textColorOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <input
                        type="color"
                        className="toolbarColor"
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(rectFillColor)
                            ? rectFillColor
                            : "#1e2a3f"
                        }
                        title={t("rect.fillCustom")}
                        aria-label={t("rect.fillCustom")}
                        disabled={rectFillApplyDisabled}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRectFillColor(v);
                          for (const id of selectedIds) {
                            const node = elementsRef.current.find((x) => x.id === id);
                            if (node?.type === "rect" && !node.locked) {
                              sendOp({ kind: "update", id, patch: { fill: v } });
                            }
                          }
                        }}
                      />
                    </div>
                  )}
                  {showShapeStrokeColor && (
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("rect.strokePenColor")}
                        <select
                          className="toolbarSelect"
                          value={shapeStrokeColor}
                          disabled={shapeStrokeApplyDisabled}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setShapeStrokeColor(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find((x) => x.id === id);
                              if (node?.type === "rect" && !node.locked) {
                                sendOp({ kind: "update", id, patch: { stroke: v } });
                              } else if (node?.type === "pen" && !node.locked) {
                                sendOp({ kind: "update", id, patch: { stroke: v } });
                              }
                            }
                          }}
                        >
                          {!TEXT_COLOR_META.some((o) => o.value === shapeStrokeColor) && (
                            <option value={shapeStrokeColor}>{t("typo.current")}</option>
                          )}
                          {textColorOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <input
                        type="color"
                        className="toolbarColor"
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(shapeStrokeColor)
                            ? shapeStrokeColor
                            : "#5b8cff"
                        }
                        title={t("rect.strokePenCustom")}
                        aria-label={t("rect.strokePenCustom")}
                        disabled={shapeStrokeApplyDisabled}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const v = e.target.value;
                          setShapeStrokeColor(v);
                          for (const id of selectedIds) {
                            const node = elementsRef.current.find((x) => x.id === id);
                            if (node?.type === "rect" && !node.locked) {
                              sendOp({ kind: "update", id, patch: { stroke: v } });
                            } else if (node?.type === "pen" && !node.locked) {
                              sendOp({ kind: "update", id, patch: { stroke: v } });
                            }
                          }
                        }}
                      />
                    </div>
                  )}
              {showStickyColor && (
              <div className="toolGroup">
                <label className="toolbarLabel">
                  {t("sticky.color")}
                  <select
                    className="toolbarSelect"
                    value={postitColor}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPostitColor(v);
                      for (const id of selectedIds) {
                        const node = elementsRef.current.find((x) => x.id === id);
                        if (node?.type === "postit" && !node.locked) {
                          sendOp({ kind: "update", id, patch: { color: v } });
                        }
                      }
                    }}
                  >
                    {postitColorOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              )}
                  {showTypoToolbar && (
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("typo.textColor")}
                        <select
                          className="toolbarSelect"
                          value={textColor}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setTextColor(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find((x) => x.id === id);
                              if (node?.type === "text" && !node.locked) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: { color: v } as Partial<BoardElement>,
                                });
                              } else if (node?.type === "rect" && !node.locked) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: { textColor: v } as Partial<BoardElement>,
                                });
                              } else if (node?.type === "postit" && !node.locked) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: { textColor: v } as Partial<BoardElement>,
                                });
                              }
                            }
                          }}
                        >
                          {!TEXT_COLOR_META.some((o) => o.value === textColor) && (
                            <option value={textColor}>{t("typo.current")}</option>
                          )}
                          {textColorOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <input
                        type="color"
                        className="toolbarColor"
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(textColor) ? textColor : "#e8eef7"
                        }
                        title={t("typo.customColor")}
                        aria-label={t("typo.customColor")}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const v = e.target.value;
                          setTextColor(v);
                          for (const id of selectedIds) {
                            const node = elementsRef.current.find((x) => x.id === id);
                            if (node?.type === "text" && !node.locked) {
                              sendOp({
                                kind: "update",
                                id,
                                patch: { color: v } as Partial<BoardElement>,
                              });
                            } else if (node?.type === "rect" && !node.locked) {
                              sendOp({
                                kind: "update",
                                id,
                                patch: { textColor: v } as Partial<BoardElement>,
                              });
                            } else if (node?.type === "postit" && !node.locked) {
                              sendOp({
                                kind: "update",
                                id,
                                patch: { textColor: v } as Partial<BoardElement>,
                              });
                            }
                          }
                        }}
                      />
                    </div>
                  )}
                  {showLinkRow && (
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("link.open")}
                        <input
                          type="url"
                          className="toolbarUrl"
                          placeholder={t("link.placeholder")}
                          value={linkDraft}
                          disabled={linkTargetLocked}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => setLinkDraft(e.target.value)}
                          onBlur={() => {
                            const v = linkDraft.trim();
                            const safe = safeExternalUrl(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find(
                                (x) => x.id === id,
                              );
                              if (
                                (node?.type === "postit" ||
                                  node?.type === "image" ||
                                  node?.type === "rect") &&
                                !node.locked
                              ) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: {
                                    linkUrl: safe ?? "",
                                  } as Partial<BoardElement>,
                                });
                              }
                            }
                            if (safe) setLinkDraft(safe);
                            else if (v === "") setLinkDraft("");
                          }}
                        />
                      </label>
                    </div>
                  )}
                  {showLayerControls && (
                    <div className="toolGroup">
                      <button
                        type="button"
                        className="toolBtn toolBtnIcon"
                        title={
                          selectionAnyUnlocked
                            ? t("layer.lockSelectionTitle")
                            : t("layer.unlockSelectionTitle")
                        }
                        aria-label={
                          selectionAnyUnlocked
                            ? t("layer.lockSelection")
                            : t("layer.unlockSelection")
                        }
                        onClick={toggleSelectionLock}
                      >
                        {selectionAnyUnlocked ? (
                          <IconLockClosed />
                        ) : (
                          <IconLockOpen />
                        )}
                      </button>
                    </div>
                  )}
                  <div className="attrPanelToggles">
                    {showTypoToolbar && (
                      <>
                        <button
                          type="button"
                          className={
                            "toolBtn attrPanelToggle" +
                            (attrSubPanel === "font" ? " active" : "")
                          }
                          title={t("dock.subpanelFontTitle")}
                          aria-label={t("dock.subpanelFontTitle")}
                          aria-pressed={attrSubPanel === "font"}
                          onClick={() =>
                            setAttrSubPanel((p) => (p === "font" ? null : "font"))
                          }
                        >
                          {t("dock.subpanelFont")}
                        </button>
                        <button
                          type="button"
                          className={
                            "toolBtn attrPanelToggle" +
                            (attrSubPanel === "placement" ? " active" : "")
                          }
                          title={t("dock.subpanelPlacementTitle")}
                          aria-label={t("dock.subpanelPlacementTitle")}
                          aria-pressed={attrSubPanel === "placement"}
                          onClick={() =>
                            setAttrSubPanel((p) =>
                              p === "placement" ? null : "placement",
                            )
                          }
                        >
                          {t("dock.subpanelPlacement")}
                        </button>
                      </>
                    )}
                    {showLayerControls && (
                      <button
                        type="button"
                        className={
                          "toolBtn attrPanelToggle" +
                          (attrSubPanel === "layer" ? " active" : "")
                        }
                        title={t("dock.subpanelLayerTitle")}
                        aria-label={t("dock.subpanelLayerTitle")}
                        aria-pressed={attrSubPanel === "layer"}
                        onClick={() =>
                          setAttrSubPanel((p) => (p === "layer" ? null : "layer"))
                        }
                      >
                        {t("dock.subpanelLayer")}
                      </button>
                    )}
                  </div>
                </div>
                {attrSubPanel === "font" && showTypoToolbar && (
                  <div className="attrToolbarSubpanel">
                    <div className="attrSubpanelHead">
                      {t("dock.subpanelFontTitle")}
                    </div>
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("typo.font")}
                        <select
                          className="toolbarSelect"
                          value={textFont}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value;
                            setTextFont(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find(
                                (x) => x.id === id,
                              );
                              if (
                                (node?.type === "text" ||
                                  node?.type === "rect" ||
                                  node?.type === "postit") &&
                                !node.locked
                              ) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: { fontFamily: v } as Partial<BoardElement>,
                                });
                              }
                            }
                          }}
                        >
                          {!TEXT_FONT_META.some((o) => o.value === textFont) && (
                            <option value={textFont}>{t("typo.current")}</option>
                          )}
                          {textFontOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="toolbarLabel">
                        {t("typo.size")}
                        <select
                          className="toolbarSelect toolbarSelectNarrow"
                          value={textSize}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            setTextSize(n);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find(
                                (x) => x.id === id,
                              );
                              if (
                                (node?.type === "text" ||
                                  node?.type === "rect" ||
                                  node?.type === "postit") &&
                                !node.locked
                              ) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: { fontSize: n } as Partial<BoardElement>,
                                });
                              }
                            }
                          }}
                        >
                          {TEXT_SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}
                {attrSubPanel === "placement" && showTypoToolbar && (
                  <div className="attrToolbarSubpanel">
                    <div className="attrSubpanelHead">
                      {t("dock.subpanelPlacementTitle")}
                    </div>
                    <div className="toolGroup">
                      <label className="toolbarLabel">
                        {t("typo.horizontal")}
                        <select
                          className="toolbarSelect toolbarSelectNarrow"
                          value={textPlacementH}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value as TextPlacementH;
                            setTextPlacementH(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find(
                                (x) => x.id === id,
                              );
                              if (
                                (node?.type === "text" ||
                                  node?.type === "rect" ||
                                  node?.type === "postit") &&
                                !node.locked
                              ) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: {
                                    textPlacementH: v,
                                  } as Partial<BoardElement>,
                                });
                              }
                            }
                          }}
                        >
                          {textPlacementHOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="toolbarLabel">
                        {t("typo.vertical")}
                        <select
                          className="toolbarSelect toolbarSelectNarrow"
                          value={textPlacementV}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const v = e.target.value as TextPlacementV;
                            setTextPlacementV(v);
                            for (const id of selectedIds) {
                              const node = elementsRef.current.find(
                                (x) => x.id === id,
                              );
                              if (
                                (node?.type === "text" ||
                                  node?.type === "rect" ||
                                  node?.type === "postit") &&
                                !node.locked
                              ) {
                                sendOp({
                                  kind: "update",
                                  id,
                                  patch: {
                                    textPlacementV: v,
                                  } as Partial<BoardElement>,
                                });
                              }
                            }
                          }}
                        >
                          {textPlacementVOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}
                {attrSubPanel === "layer" && showLayerControls && (
                  <div className="attrToolbarSubpanel">
                    <div className="attrSubpanelHead">
                      {t("dock.subpanelLayerTitle")}
                    </div>
                    <div className="toolGroup">
                      <button
                        type="button"
                        className="toolBtn"
                        title={t("layer.forwardTitle")}
                        onClick={bringForward}
                        disabled={selectedIds.length === 0 || selectionHasLocked}
                      >
                        {t("layer.forward")}
                      </button>
                      <button
                        type="button"
                        className="toolBtn"
                        title={t("layer.backwardTitle")}
                        onClick={sendBackward}
                        disabled={selectedIds.length === 0 || selectionHasLocked}
                      >
                        {t("layer.backward")}
                      </button>
                    </div>
                    <div
                      className="toolGroup layerAlignGrid"
                      role="group"
                      aria-label={t("layer.alignGroupAria")}
                    >
                      {LAYER_ALIGN_TOOLBAR.map(
                        ({ kind, minSelected, labelKey, titleKey, Icon }) => (
                          <button
                            key={kind}
                            type="button"
                            className="toolBtn toolBtnIcon"
                            title={t(titleKey)}
                            aria-label={t(labelKey)}
                            disabled={
                              selectedIds.length < minSelected ||
                              selectionHasLocked
                            }
                            onClick={() => alignOrDistributeSelection(kind)}
                          >
                            <Icon />
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <div
        className="birdEyeWrap"
        role="region"
        aria-label={t("view.birdEyeAria")}
      >
        <div
          className="birdEyeCanvas"
          title={t("view.birdEyeTitle")}
          onPointerDown={onBirdEyePointerDown}
        >
          {birdEyeLayout.items.map((it) => (
            <div
              key={it.id}
              className="birdEyeItem"
              style={{
                left: it.left,
                top: it.top,
                width: it.width,
                height: it.height,
              }}
            />
          ))}
          <div
            className="birdEyeViewport"
            style={{
              left: birdEyeLayout.viewportMini.left,
              top: birdEyeLayout.viewportMini.top,
              width: birdEyeLayout.viewportMini.width,
              height: birdEyeLayout.viewportMini.height,
            }}
          />
        </div>
      </div>
      <div
        ref={viewportRef}
        className={
          "viewport" +
          (spaceDown ? " panning" : "") +
          (isCreationTool(tool) ? " viewportCreationTool" : "") +
          (marqueeBox ? " viewportMarquee" : "")
        }
        role="region"
        aria-label={t("canvas.aria")}
        tabIndex={-1}
        onPointerDown={onViewportDown}
        onPointerMove={onViewportMove}
        onPointerLeave={onViewportPointerLeave}
      >
        <button
          type="button"
          className="toolBtn viewportCopyLink"
          title={t("canvas.copyLinkTitle")}
          onClick={copyLink}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {t("canvas.copyLink")}
        </button>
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
            const disp = displayEl(el, resizePreview, dragBox, optimisticLayoutById);
            return (
              <div key={el.id}>
                <BoardItem
                  el={disp}
                  selected={selectedSet.has(el.id)}
                  tool={tool}
                  creationBorderHover={creationBorderHoverId === el.id}
                  boardReadOnly={readOnly}
                  onBodyDown={(e) => onElementDown(e, disp)}
                  queueTextPatch={queueTextPatch}
                  onLockToggle={toggleElementLock}
                />
                {selectedIds.length === 1 &&
                  selectedIds[0] === el.id &&
                  (tool === "select" || isCreationTool(tool)) &&
                  !disp.locked &&
                  !readOnly && (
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
          {marqueeBox && (
            <div
              className="marqueeSelection"
              style={{
                left: marqueeBox.x,
                top: marqueeBox.y,
                width: marqueeBox.w,
                height: marqueeBox.h,
                zIndex: 999_998,
              }}
              aria-hidden={true}
            />
          )}
        </div>
      </div>
      <div className="boardStatus" aria-live="polite">
        <span
          className={
            readOnly
              ? "boardStatusPiece"
              : connected
                ? "boardStatusPiece boardStatusLive"
                : "boardStatusPiece"
          }
        >
          {readOnly
            ? t("backup.statusReadOnly")
            : connected
              ? t("board.live")
              : t("board.connecting")}
        </span>
        <span className="boardStatusSep" aria-hidden="true">
          ·
        </span>
        <span className="boardStatusPiece" title={boardId}>
          {t("board.idLine", {
            id: boardId.length > 14 ? `${boardId.slice(0, 12)}…` : boardId,
          })}
        </span>
        <span className="boardStatusSep" aria-hidden="true">
          ·
        </span>
        <span className="boardStatusPiece">{displayName}</span>
        <span className="boardStatusSep" aria-hidden="true">
          ·
        </span>
        <span className="boardStatusPiece boardStatusRev">
          {t("board.revLine", { rev: revision })}
        </span>
      </div>
    </div>
  );
}

const BOARD_TEXT_LINE_HEIGHT = 1.35;

function textareaLineClampLines(
  boxH: number,
  padTop: number,
  padBottom: number,
  borderVertical: number,
  fontSize: number,
  lineHeightMult: number,
): number {
  const linePx = fontSize * lineHeightMult;
  const inner = boxH - borderVertical - padTop - padBottom;
  return Math.max(1, Math.floor(inner / linePx));
}

function BoardItem({
  el,
  selected,
  tool,
  creationBorderHover = false,
  boardReadOnly = false,
  onBodyDown,
  queueTextPatch,
  onLockToggle,
}: {
  el: BoardElement;
  selected: boolean;
  tool: ToolKind;
  creationBorderHover?: boolean;
  boardReadOnly?: boolean;
  onBodyDown: (e: React.PointerEvent) => void;
  queueTextPatch: (id: string, patch: Partial<BoardElement>) => void;
  onLockToggle: (id: string) => void;
}) {
  const { t } = useI18n();
  const [postitText, setPostitText] = useState(() =>
    el.type === "postit" ? el.text : "",
  );
  const [label, setLabel] = useState(() => (el.type === "text" ? el.content : ""));
  const [rectContent, setRectContent] = useState(() =>
    el.type === "rect" ? (el.content ?? "") : "",
  );

  useEffect(() => {
    if (el.type === "postit") setPostitText(el.text);
  }, [el.type === "postit" ? el.text : null, el.id]);

  useEffect(() => {
    if (el.type === "text") setLabel(el.content);
  }, [el.type === "text" ? el.content : null, el.id]);

  useEffect(() => {
    if (el.type === "rect") setRectContent(el.content ?? "");
  }, [el.type === "rect" ? el.content : null, el.id]);

  const [boardTextFocused, setBoardTextFocused] = useState(false);

  useEffect(() => {
    setBoardTextFocused(false);
  }, [el.id]);

  const locked = !!el.locked;
  const ro = boardReadOnly || locked;
  const bodyCursor = ro
    ? "default"
    : tool === "select"
      ? "move"
      : creationBorderHover
        ? "move"
        : "crosshair";
  const elClass = (base: string) =>
    base + (selected ? " selected" : "") + (locked ? " locked" : "");

  const common = {
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    zIndex: el.z,
  } as const;

  if (el.type === "rect") {
    const fontFamily = el.fontFamily ?? DEFAULT_TEXT_FONT;
    const fontSize = el.fontSize ?? 20;
    const tc = el.textColor ?? "#e8eef7";
    const ph = el.textPlacementH ?? "left";
    const pv = el.textPlacementV ?? "top";
    const fillHeight = pv === "top";
    const linkHref = safeExternalUrl(el.linkUrl);
    const rectPadBottom = linkHref ? 36 : 8;
    const rectLineLines = textareaLineClampLines(
      el.h,
      8,
      rectPadBottom,
      2 * el.strokeWidth,
      fontSize,
      BOARD_TEXT_LINE_HEIGHT,
    );
    return (
      <div
        className={elClass("el")}
        style={{
          ...common,
          background: el.fill,
          border: `${el.strokeWidth}px solid ${el.stroke}`,
          borderRadius: el.borderRadius,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: flexJustifyForPlacementV(pv),
          alignItems: "stretch",
          padding: 8,
          paddingBottom: rectPadBottom,
          cursor: bodyCursor,
          boxSizing: "border-box",
        }}
        onPointerDown={onBodyDown}
      >
        <textarea
          className="elTextArea"
          value={rectContent}
          readOnly={ro}
          onChange={(e) => {
            const v = e.target.value;
            setRectContent(v);
            queueTextPatch(el.id, { content: v } as Partial<BoardElement>);
          }}
          onFocus={() => setBoardTextFocused(true)}
          onBlur={() => setBoardTextFocused(false)}
          style={{
            width: "100%",
            flex: fillHeight ? 1 : "0 1 auto",
            minHeight: 0,
            maxHeight: fillHeight ? undefined : "100%",
            resize: "none",
            border: "none",
            background: "transparent",
            color: tc,
            fontSize,
            fontFamily,
            lineHeight: BOARD_TEXT_LINE_HEIGHT,
            outline: "none",
            cursor: "inherit",
            textAlign: ph,
            boxSizing: "border-box",
            scrollbarWidth: "none",
            wordBreak: "break-word",
            ...(boardTextFocused
              ? {
                  display: "block",
                  overflowX: "hidden",
                  overflowY: "auto",
                }
              : {
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: rectLineLines,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }),
          }}
          onPointerDown={(e) => {
            if (!ro && tool !== "select") e.stopPropagation();
          }}
        />
        {linkHref && <ItemLinkAnchor href={linkHref} />}
        {locked && (
          <ElementLockChip elementId={el.id} locked onToggle={onLockToggle} />
        )}
      </div>
    );
  }

  if (el.type === "postit") {
    const fontFamily = el.fontFamily ?? DEFAULT_TEXT_FONT;
    const fontSize = el.fontSize ?? 16;
    const tc = el.textColor ?? "#111827";
    const ph = el.textPlacementH ?? "left";
    const pv = el.textPlacementV ?? "top";
    const fillHeight = pv === "top";
    const linkHref = safeExternalUrl(el.linkUrl);
    const postitPadBottom = linkHref ? 40 : 10;
    const postitLineLines = textareaLineClampLines(
      el.h,
      10,
      postitPadBottom,
      0,
      fontSize,
      BOARD_TEXT_LINE_HEIGHT,
    );
    return (
      <div
        className={elClass("el")}
        style={{
          ...common,
          background: el.color,
          borderRadius: 4,
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
          padding: 10,
          paddingBottom: postitPadBottom,
          cursor: bodyCursor,
          display: "flex",
          flexDirection: "column",
          justifyContent: flexJustifyForPlacementV(pv),
          alignItems: "stretch",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
        onPointerDown={onBodyDown}
      >
        <textarea
          className="elTextArea"
          value={postitText}
          readOnly={ro}
          onChange={(e) => {
            const v = e.target.value;
            setPostitText(v);
            queueTextPatch(el.id, { text: v } as Partial<BoardElement>);
          }}
          onFocus={() => setBoardTextFocused(true)}
          onBlur={() => setBoardTextFocused(false)}
          style={{
            width: "100%",
            flex: fillHeight ? 1 : "0 1 auto",
            minHeight: 0,
            maxHeight: fillHeight ? undefined : "100%",
            resize: "none",
            border: "none",
            background: "transparent",
            color: tc,
            fontSize,
            fontFamily,
            lineHeight: BOARD_TEXT_LINE_HEIGHT,
            outline: "none",
            cursor: "inherit",
            textAlign: ph,
            boxSizing: "border-box",
            scrollbarWidth: "none",
            wordBreak: "break-word",
            ...(boardTextFocused
              ? {
                  display: "block",
                  overflowX: "hidden",
                  overflowY: "auto",
                }
              : {
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: postitLineLines,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }),
          }}
          onPointerDown={(e) => {
            if (!ro && tool !== "select") e.stopPropagation();
          }}
        />
        {linkHref && <ItemLinkAnchor href={linkHref} />}
        {locked && (
          <ElementLockChip elementId={el.id} locked onToggle={onLockToggle} />
        )}
      </div>
    );
  }

  if (el.type === "image") {
    const href = safeExternalUrl(el.linkUrl);
    const src = safeImageSrc(el.src);
    return (
      <div
        className={elClass("el elImage")}
        style={{
          ...common,
          cursor: bodyCursor,
          overflow: "hidden",
          borderRadius: 8,
          background: "#0f1419",
        }}
        onPointerDown={onBodyDown}
      >
        {src ? (
          <img
            src={src}
            alt=""
            draggable={false}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              pointerEvents: "none",
            }}
          />
        ) : (
          <span className="elImageBad">{t("image.invalid")}</span>
        )}
        {href && <ItemLinkAnchor href={href} />}
        {locked && (
          <ElementLockChip elementId={el.id} locked onToggle={onLockToggle} />
        )}
      </div>
    );
  }

  if (el.type === "text") {
    const fontFamily = el.fontFamily ?? DEFAULT_TEXT_FONT;
    const ph = el.textPlacementH ?? "left";
    const pv = el.textPlacementV ?? "middle";
    return (
      <div
        className={elClass("el")}
        style={{
          ...common,
          color: el.color,
          fontSize: el.fontSize,
          fontFamily,
          display: "flex",
          flexDirection: "row",
          alignItems: flexAlignForPlacementV(pv),
          cursor: bodyCursor,
          overflow: "hidden",
          minWidth: 0,
        }}
        onPointerDown={onBodyDown}
      >
        <input
          className="elTextInput"
          value={label}
          readOnly={ro}
          onChange={(e) => {
            const v = e.target.value;
            setLabel(v);
            queueTextPatch(el.id, { content: v } as Partial<BoardElement>);
          }}
          onFocus={() => setBoardTextFocused(true)}
          onBlur={() => setBoardTextFocused(false)}
          style={{
            width: "100%",
            minWidth: 0,
            border: "none",
            background: "transparent",
            color: "inherit",
            fontSize: "inherit",
            fontFamily: "inherit",
            outline: "none",
            cursor: "inherit",
            textAlign: ph,
            overflow: "hidden",
            textOverflow: boardTextFocused ? "clip" : "ellipsis",
            whiteSpace: "nowrap",
            scrollbarWidth: "none",
          }}
          onPointerDown={(e) => {
            if (!ro && tool !== "select") e.stopPropagation();
          }}
        />
        {locked && (
          <ElementLockChip elementId={el.id} locked onToggle={onLockToggle} />
        )}
      </div>
    );
  }

  if (el.type === "pen") {
    const pts = el.points.map((p) => `${p.x * el.w},${p.y * el.h}`).join(" ");
    return (
      <div
        className={elClass("el elPenHost")}
        style={{ ...common, overflow: "visible", cursor: bodyCursor }}
        onPointerDown={onBodyDown}
      >
        <svg
          width={el.w}
          height={el.h}
          style={{ display: "block", overflow: "visible", pointerEvents: "none" }}
          aria-hidden={true}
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
        {locked && (
          <ElementLockChip elementId={el.id} locked onToggle={onLockToggle} />
        )}
      </div>
    );
  }

  return null;
}
