"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** A thin line along the top from the moment a link is used until its page arrives. */
export function ProgressBar() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null);

  useEffect(() => {
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented && !(event.target as Element).closest("a")) return;
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element).closest("a");
      if (!link || link.target || link.download || link.protocol !== location.protocol || link.origin !== location.origin || link.hash) return;
      if (link.pathname + link.search !== location.pathname + location.search) setFrom(here);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [here]);

  if (from !== here) return null;
  return (
    <div aria-hidden="true" className="no-print fixed inset-x-0 top-0 z-60 h-0.75 overflow-hidden">
      <div className="h-full w-1/3 animate-[progress_1.1s_ease-in-out_infinite] bg-gold" />
    </div>
  );
}
