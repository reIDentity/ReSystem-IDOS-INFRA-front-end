"use client";

import { useEffect, useState } from "react";

/**
 * Cycles through words in one slot: the current word rolls up and out while the next rolls in
 * from below. All words share one grid cell, so the slot keeps the widest word's width (no
 * layout shift). Reduced motion swaps words without movement.
 */
export function RotatingWord({ words, interval = 2200, className = "" }: { words: string[]; interval?: number; className?: string }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setIndex(i => (i + 1) % words.length), interval);
    return () => window.clearInterval(id);
  }, [words.length, interval]);
  const previous = (index - 1 + words.length) % words.length;
  return (
    <span className={`rotating-word ${className}`} aria-hidden>
      {words.map((word, i) => (
        <span key={word} className="rotating-word-item" data-state={i === index ? "in" : i === previous ? "out" : "next"}>
          {word}
        </span>
      ))}
    </span>
  );
}
