export const TOOL_DOCK_STORAGE_KEY = "planner-tool-dock";

export type ToolDockPrefsV1 = {
  v: 1;
  floating: boolean;
  x: number;
  y: number;
};

export const DEFAULT_TOOL_DOCK_PREFS: ToolDockPrefsV1 = {
  v: 1,
  floating: false,
  x: 12,
  y: 72,
};

export function loadToolDockPrefs(): ToolDockPrefsV1 {
  try {
    const raw = localStorage.getItem(TOOL_DOCK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TOOL_DOCK_PREFS };
    const p = JSON.parse(raw) as Partial<ToolDockPrefsV1>;
    if (
      p?.v === 1 &&
      typeof p.floating === "boolean" &&
      typeof p.x === "number" &&
      typeof p.y === "number" &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y)
    ) {
      return { v: 1, floating: p.floating, x: p.x, y: p.y };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_TOOL_DOCK_PREFS };
}

export function saveToolDockPrefs(p: ToolDockPrefsV1): void {
  try {
    localStorage.setItem(TOOL_DOCK_STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function clampToolDockPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number,
): { x: number; y: number } {
  const pad = 8;
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return {
    x: Math.round(Math.max(pad, Math.min(vw - w - pad, x))),
    y: Math.round(Math.max(pad, Math.min(vh - h - pad, y))),
  };
}
