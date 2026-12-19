import { useLayoutEffect, useRef, useState } from "react";

interface Props {
  items: string[];
  order: number[];
  onChange: (order: number[]) => void;
}

export default function OrderingList({ items, order, onChange }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const previous = useRef<Map<Element, number> | null>(null);
  const [drag, setDrag] = useState<{
    pointer: number; from: number; to: number; start: number; delta: number; boxes: DOMRect[];
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // Animate from each row's last visible position, including interrupted moves.
  useLayoutEffect(() => {
    const positions = previous.current;
    previous.current = null;
    if (!positions || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [row, top] of positions) {
      row.getAnimations().forEach(a => a.cancel());
      const delta = top - row.getBoundingClientRect().top;
      if (delta) row.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }],
        { duration: 180, easing: "ease-out" });
    }
  }, [order, drag]);

  function move(from: number, to: number) {
    previous.current = new Map(Array.from(list.current!.children, row => [row, row.getBoundingClientRect().top]));
    setDrag(null);
    if (from === to) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
    setAnnouncement(`${items[order[from]]}, position ${to + 1} of ${order.length}`);
  }

  function offset(i: number) {
    if (!drag) return 0;
    const { from, to, delta, boxes } = drag;
    if (i === from) return delta;
    const gap = boxes[1].top - boxes[0].bottom;
    const distance = boxes[from].height + gap;
    if (from < i && i <= to) return -distance;
    if (to <= i && i < from) return distance;
    return 0;
  }

  return <>
    <p className="text-sm text-[var(--mist)] mb-2">Drag the grip or use the arrows to move each item.</p>
    <ol ref={list} className="grid gap-2" aria-label="Your order"
      onPointerMove={e => {
        if (!drag || drag.pointer !== e.pointerId) return;
        const { boxes, from } = drag;
        const delta = Math.max(boxes[0].top - boxes[from].top,
          Math.min(boxes[boxes.length - 1].bottom - boxes[from].bottom, e.clientY - drag.start));
        const edge = delta > 0 ? boxes[from].bottom : boxes[from].top;
        let to = from;
        boxes.forEach((box, i) => {
          const middle = box.top + box.height / 2;
          if (i > from && edge + delta > middle) to = i;
          if (i < from && edge + delta < middle) to = Math.min(i, to);
        });
        setDrag({ ...drag, delta, to });
      }}
      onPointerUp={e => { if (drag?.pointer === e.pointerId) move(drag.from, drag.to); }}
      onLostPointerCapture={e => { if (drag?.pointer === e.pointerId) setDrag(null); }}>
      {order.map((id, i) => {
        const active = drag?.from === i;
        const shift = offset(i);
        const rank = active ? drag.to : i + Math.sign(shift);
        return <li key={id} style={{ transform: shift ? `translateY(${shift}px)` : undefined }}
          className={`relative flex items-center gap-2 rounded-2xl border bg-[var(--well)] p-1.5 ${active
            ? "z-10 border-[var(--saffron)] shadow-xl" : "border-[#3a3163]"} ${drag && !active ? "motion-safe:transition-transform" : ""}`}>
          <span aria-hidden="true" className="flex h-11 items-center gap-1 touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={e => {
              if (drag || e.button !== 0) return;
              const rows = Array.from(list.current!.children);
              rows.forEach(row => row.getAnimations().forEach(a => a.cancel()));
              list.current!.setPointerCapture(e.pointerId);
              setDrag({ pointer: e.pointerId, from: i, to: i, start: e.clientY, delta: 0, boxes: rows.map(r => r.getBoundingClientRect()) });
            }}>
            <svg width="16" height="24" fill="currentColor" className="text-[var(--mist)]">
              {[5, 12, 19].map(y => <g key={y}><circle cx="5" cy={y} r="1.6"/><circle cx="11" cy={y} r="1.6"/></g>)}
            </svg>
            <span className="grid place-items-center w-7 h-7 rounded-full bg-[#3a3163] font-display text-lg">{rank + 1}</span>
          </span>
          <span className="flex-1 min-w-0 break-words text-[var(--snow)]">{items[id]}</span>
          <span className="flex shrink-0">
            {[-1, 1].map(step => <button key={step} type="button" aria-label={`Move ${items[id]} ${step < 0 ? "up" : "down"}`}
              disabled={!!drag || i + step < 0 || i + step >= order.length} onClick={() => move(i, i + step)}
              className="w-11 h-11 rounded-xl text-[var(--mist)] hover:bg-white/5 disabled:opacity-25">
              {step < 0 ? "▲" : "▼"}
            </button>)}
          </span>
        </li>;
      })}
    </ol>
    <span role="status" className="sr-only">{announcement}</span>
  </>;
}
