import { useRef } from "react";

export function move(list, from, to) {
  const out = [...list];
  const [it] = out.splice(from, 1);
  out.splice(to, 0, it);
  return out;
}

/**
 * Drag-and-drop reordering (mouse) for a list. Spread the returned props on the
 * element that should be draggable. Up/down buttons remain for touch and keyboard.
 */
export function useReorder(list, onChange) {
  const from = useRef(null);
  return (i) => ({
    draggable: true,
    onDragStart: (e) => {
      from.current = i;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(i));
      e.currentTarget.classList.add("is-dragging");
    },
    onDragEnd: (e) => {
      from.current = null;
      e.currentTarget.classList.remove("is-dragging");
    },
    onDragOver: (e) => {
      if (from.current == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    },
    onDrop: (e) => {
      e.preventDefault();
      const f = from.current;
      from.current = null;
      if (f == null || f === i) return;
      onChange(move(list, f, i));
    },
  });
}
