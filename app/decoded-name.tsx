"use client";
import { useEffect, useState } from "react";

const mask = "*******";
const glyphs = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";

export function DecodedName({ name }: { name?: string }) {
  const [frame, setFrame] = useState(mask);
  useEffect(() => {
    if (!name) return;
    const letters = Array.from(
      new Intl.Segmenter().segment(name),
      (part) => part.segment,
    );
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    const timer = window.setInterval(() => {
      const progress = (performance.now() - start) / 1800;
      if (progress >= 1 || reduced.matches) {
        clearInterval(timer);
        setFrame(name);
        return;
      }
      const locked = Math.floor(progress * letters.length);
      setFrame(
        letters
          .map((letter, i) =>
            i < locked || !letter.trim()
              ? letter
              : glyphs[Math.floor(Math.random() * glyphs.length)],
          )
          .join(""),
      );
    }, 70);
    return () => clearInterval(timer);
  }, [name]);

  return (
    <div
      className="decoded-name"
      role="status"
      aria-label={name ?? "Classified identity"}
    >
      <span aria-hidden="true">{frame}</span>
    </div>
  );
}
