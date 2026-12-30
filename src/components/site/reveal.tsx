"use client";

import { useEffect, useRef } from "react";

/**
 * Fades content in as it scrolls into view. Content is only hidden once this
 * runs, so it stays readable without JavaScript. CSS ignores the hidden state
 * when the visitor prefers reduced motion.
 */
export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    element.dataset.reveal = "waiting";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.reveal = "shown";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(element);
    // Keyboard focus must never land on something invisible.
    const show = () => (element.dataset.reveal = "shown");
    element.addEventListener("focusin", show);
    return () => {
      observer.disconnect();
      element.removeEventListener("focusin", show);
      delete element.dataset.reveal;
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
