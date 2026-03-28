/** Shared WS + persistence types (client + server). */

export type ToolKind = "select" | "postit" | "rect" | "text" | "pen";

/** Horizontal text position inside the element box */
export type TextPlacementH = "left" | "center" | "right";
/** Vertical text position inside the element box */
export type TextPlacementV = "top" | "middle" | "bottom";

export type BoardElement =
  | RectElement
  | PostItElement
  | TextElement
  | PenElement
  | ImageElement;

export type RectElement = {
  id: string;
  type: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  /** When true, cannot move, resize, or edit */
  locked?: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderRadius: number;
  /** Inner text (multi-line); omit on legacy boards */
  content?: string;
  fontSize?: number;
  fontFamily?: string;
  /** Label color (distinct from rect `fill` / `stroke`) */
  textColor?: string;
  textPlacementH?: TextPlacementH;
  textPlacementV?: TextPlacementV;
  /** http(s) URL; opens in new tab when set */
  linkUrl?: string;
};

export type PostItElement = {
  id: string;
  type: "postit";
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  locked?: boolean;
  text: string;
  /** Sticky background */
  color: string;
  fontSize?: number;
  fontFamily?: string;
  /** Ink color (distinct from sticky `color`) */
  textColor?: string;
  textPlacementH?: TextPlacementH;
  textPlacementV?: TextPlacementV;
  /** http(s) URL; opens in new tab when set */
  linkUrl?: string;
};

export type TextElement = {
  id: string;
  type: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  locked?: boolean;
  content: string;
  fontSize: number;
  color: string;
  /** CSS font stack; omit on legacy persisted boards */
  fontFamily?: string;
  textPlacementH?: TextPlacementH;
  textPlacementV?: TextPlacementV;
};

export type PenElement = {
  id: string;
  type: "pen";
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  locked?: boolean;
  stroke: string;
  strokeWidth: number;
  /** Normalized points 0..1 relative to element w,h bbox */
  points: { x: number; y: number }[];
};

export type ImageElement = {
  id: string;
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  locked?: boolean;
  /** data:image/…;base64,… or https URL */
  src: string;
  linkUrl?: string;
};

export type BoardSnapshot = {
  revision: number;
  elements: BoardElement[];
};

export type ClientOpMessage = {
  t: "op";
  name?: string;
  op:
    | { kind: "add"; element: BoardElement }
    | { kind: "update"; id: string; patch: Partial<BoardElement> }
    | { kind: "delete"; id: string };
};

export type ClientCursorMessage = {
  t: "cursor";
  name: string;
  sessionId: string;
  boardX: number;
  boardY: number;
};

export type ClientMessage = ClientOpMessage | ClientCursorMessage;

export type ServerSnapshotMessage = {
  t: "snapshot";
  revision: number;
  elements: BoardElement[];
};

export type ServerPatchMessage = {
  t: "patch";
  revision: number;
  op: ClientOpMessage["op"];
};

export type ServerCursorsMessage = {
  t: "cursors";
  peers: { name: string; sessionId: string; boardX: number; boardY: number }[];
};

export type ServerMessage = ServerSnapshotMessage | ServerPatchMessage | ServerCursorsMessage;

export const STORAGE_NAME_KEY = "whiteboard_display_name";

export const BOARD_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeBoardId(raw: string | null): string | null {
  if (!raw || !BOARD_ID_RE.test(raw)) return null;
  return raw;
}
