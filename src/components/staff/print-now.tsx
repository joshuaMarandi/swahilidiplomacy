"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { text } from "@/i18n";

export function PrintNow() {
  useEffect(() => {
    const timer = setTimeout(() => window.print(), 400);
    return () => clearTimeout(timer);
  }, []);
  return <Button className="no-print" onClick={() => window.print()}>{text.actions.print}</Button>;
}
