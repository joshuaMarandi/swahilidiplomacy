"use client";

import { Button } from "@/components/ui/button";

export default function SiteError({ retry }: { retry: () => void }) {
  return (
    <div className="site-width flex flex-col items-center py-24 text-center md:py-36" role="alert">
      <h1 className="text-[clamp(1.875rem,3.4vw,3.125rem)]">This page did not load</h1>
      <p className="mt-5 max-w-xl text-lg text-muted-foreground">Something went wrong on our side. Please try again.</p>
      <Button onClick={() => retry()} className="mt-8">
        Try again
      </Button>
    </div>
  );
}
