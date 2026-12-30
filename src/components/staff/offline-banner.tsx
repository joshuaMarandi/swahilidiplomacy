"use client";

import { useSyncExternalStore } from "react";
import { text } from "@/i18n";

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <div role="status" className="no-print">
      {!online && <p className="bg-gold px-4 py-1.5 text-center text-sm font-medium text-[#143C32]">{text.shell.offline}</p>}
    </div>
  );
}
