"use client";

import { Button } from "@/components/ui/button";
import { text } from "@/i18n";

export default function StaffError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h2 className="text-xl">{text.errors.title}</h2>
      <p>{text.errors.text}</p>
      <Button onClick={reset}>{text.actions.retry}</Button>
    </div>
  );
}
