import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <SiteShell>
      <div className="site-width flex flex-col items-center py-24 text-center md:py-36">
        <h1 className="text-[clamp(1.875rem,3.4vw,3.125rem)]">We could not find that page</h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          The address may be mistyped, or the page may have been removed.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Button asChild>
            <Link href="/">Go to the home page</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/programs">Explore our programs</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
