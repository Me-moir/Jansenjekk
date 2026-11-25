"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import s from "./RippleGrid.module.css";

/** Side of one cell, in px. */
const CELL = 56;

type Cell = { row: number; col: number };

/**
 * A grid of faint cells behind the Work landing. Hovering a cell lifts it;
 * clicking one sends a ripple outward, each cell flashing later and for
 * longer the farther it sits from the click (a port of Aceternity's
 * Background Ripple Effect).
 */
export function RippleGrid({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ rows: 8, cols: 27 });
  const [clicked, setClicked] = useState<Cell | null>(null);
  const [rippleKey, setRippleKey] = useState(0);

  // Enough cells to cover the area behind the landing, whatever its size.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const cols = Math.max(1, Math.ceil(width / CELL) + 1);
      const rows = Math.max(1, Math.ceil(height / CELL));
      setSize((prev) => (prev.cols === cols && prev.rows === rows ? prev : { rows, cols }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={root} className={[s.root, className].filter(Boolean).join(" ")} aria-hidden="true">
      <DivGrid
        key={`base-${rippleKey}`}
        rows={size.rows}
        cols={size.cols}
        clicked={clicked}
        onCellClick={(row, col) => {
          setClicked({ row, col });
          setRippleKey((k) => k + 1);
        }}
      />
    </div>
  );
}

function DivGrid({
  rows,
  cols,
  clicked,
  onCellClick,
}: {
  rows: number;
  cols: number;
  clicked: Cell | null;
  onCellClick: (row: number, col: number) => void;
}) {
  const cells = useMemo(() => Array.from({ length: rows * cols }, (_, i) => i), [rows, cols]);

  return (
    <div
      className={s.grid}
      style={{
        gridTemplateColumns: `repeat(${cols}, ${CELL}px)`,
        gridTemplateRows: `repeat(${rows}, ${CELL}px)`,
        width: cols * CELL,
        height: rows * CELL,
      }}
    >
      {cells.map((i) => {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const distance = clicked ? Math.hypot(clicked.row - row, clicked.col - col) : 0;
        const style = clicked
          ? ({ "--delay": `${Math.max(0, distance * 55)}ms`, "--duration": `${200 + distance * 80}ms` } as CSSProperties)
          : undefined;
        return (
          <div
            key={i}
            className={s.cell}
            data-ripple={clicked ? "" : undefined}
            style={style}
            onClick={() => onCellClick(row, col)}
          />
        );
      })}
    </div>
  );
}
