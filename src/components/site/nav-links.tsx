"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { primaryNav } from "@/lib/site";
import { cn } from "@/lib/utils";

export function NavLinks({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className={className}>
      {primaryNav.map(({ href, label }) => {
        const inSection = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={pathname === href ? "page" : inSection ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center border-b-2 border-transparent transition-colors hover:border-current",
                inSection && "border-primary font-medium hover:border-primary",
              )}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
