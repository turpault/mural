import type { BoardElement, ClientOpMessage } from "../shared/protocol";

export function applyPatchToElements(
  elements: BoardElement[],
  op: ClientOpMessage["op"],
): BoardElement[] {
  switch (op.kind) {
    case "add": {
      const rest = elements.filter((e) => e.id !== op.element.id);
      return [...rest, op.element];
    }
    case "update": {
      return elements.map((e) =>
        e.id === op.id ? ({ ...(e as object), ...(op.patch as object) } as BoardElement) : e,
      );
    }
    case "delete":
      return elements.filter((e) => e.id !== op.id);
  }
}
