import type { BoardElement, ClientOpMessage } from "../shared/protocol";

const MAX_UNDO_STACK = 100;

export type HistoryEntry = {
  forward: ClientOpMessage["op"];
  inverse: ClientOpMessage["op"];
};

function previousValuesForPatch(
  el: BoardElement,
  patch: Partial<BoardElement>,
): Partial<BoardElement> {
  const prev: Partial<BoardElement> = {};
  const elRec = el as Record<string, unknown>;
  for (const k of Object.keys(patch)) {
    const v = elRec[k];
    if (Array.isArray(v)) {
      (prev as Record<string, unknown>)[k] = structuredClone(v);
    } else if (v !== undefined && typeof v === "object" && v !== null) {
      (prev as Record<string, unknown>)[k] = structuredClone(v);
    } else {
      (prev as Record<string, unknown>)[k] = v;
    }
  }
  return prev;
}

/** Inverse op to apply so the board returns to `elementsBefore` after `forward` is applied. */
export function inverseOpForState(
  forward: ClientOpMessage["op"],
  elementsBefore: BoardElement[],
): ClientOpMessage["op"] | null {
  switch (forward.kind) {
    case "add":
      return { kind: "delete", id: forward.element.id };
    case "delete": {
      const el = elementsBefore.find((e) => e.id === forward.id);
      if (!el) return null;
      return { kind: "add", element: structuredClone(el) };
    }
    case "update": {
      const el = elementsBefore.find((e) => e.id === forward.id);
      if (!el) return null;
      return {
        kind: "update",
        id: forward.id,
        patch: previousValuesForPatch(el, forward.patch),
      };
    }
  }
}

export function pushUndoEntry(
  stack: HistoryEntry[],
  entry: HistoryEntry,
): HistoryEntry[] {
  return [...stack, entry].slice(-MAX_UNDO_STACK);
}
