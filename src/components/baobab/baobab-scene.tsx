"use client";

import { Component, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Pause, Play, X } from "lucide-react";
import tree from "@/assets/baobab.webp";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { countries as allCountries } from "./africa";
import type { BaobabItem, BaobabSceneProps, Part } from "./types";

const BaobabCanvas = dynamic(() => import("./baobab-canvas"), { ssr: false });

// Nothing is written on the tree: visitors find its meaning by touching it.
// These buttons stay out of sight until reached by keyboard or screen reader.
const parts: { id: Part; label: string }[] = [
  { id: "culture", label: "Touch the roots" },
  { id: "diplomacy", label: "Explore the leaves" },
];

/** Leaves that fall while the 3D tree loads: place, size, colour, seconds to fall, and seconds already fallen. */
const drifting = [
  ["24%", 18, "#D6BA70", 5.5, 0.4],
  ["68%", 15, "#7FA95B", 6.5, 2.6],
  ["44%", 20, "#E4CD8F", 6, 4.1],
  ["80%", 17, "#D6BA70", 7, 5.2],
  ["14%", 14, "#7FA95B", 7.5, 3.3],
  ["57%", 16, "#C9A44C", 6.8, 1.3],
] as const;

function DriftingLeaves({ done }: { done: boolean }) {
  return (
    <div aria-hidden="true" className="drift pointer-events-none!" data-done={done}>
      {drifting.map(([x, size, tone, time, fallen]) => (
        <svg
          key={x}
          viewBox="-10 -10 20 20"
          style={{ "--x": x, "--size": `${size}px`, "--tone": tone, "--time": `${time}s`, "--wait": `-${fallen}s` } as React.CSSProperties}
        >
          {[0, 52, -52, 104, -104].map((turn) => (
            <path key={turn} transform={`rotate(${turn})`} d="M0 1Q-3.4-5 0-10Q3.4-5 0 1Z" />
          ))}
        </svg>
      ))}
    </div>
  );
}

/** True only where the 3D tree should run well. Everyone else keeps the picture. */
function canShow3D() {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (device.connection?.saveData || (device.deviceMemory ?? 8) <= 2 || device.hardwareConcurrency <= 2) return false;
  try {
    const context = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
}

/** If the 3D code fails for any reason, the picture stays and the page works. */
class Fallback extends Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const published = (items: BaobabItem[] = []) => items.filter((item) => item.status === "published");

function Items({ items }: { items: BaobabItem[] }) {
  return (
    <ul className="space-y-3">
      {items.map(({ title, text, href }) => (
        <li key={title}>
          <p className="font-medium text-strong">
            {href ? (
              <Link href={href} className="underline underline-offset-4">
                {title}
              </Link>
            ) : (
              title
            )}
          </p>
          <p>{text}</p>
        </li>
      ))}
    </ul>
  );
}

export function BaobabScene({ topics, countries, contributeHref }: BaobabSceneProps) {
  const frame = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const partButtons = useRef<Partial<Record<Part, HTMLButtonElement | null>>>({});
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<"waiting" | "loading" | "live" | "picture">("waiting");
  const [inView, setInView] = useState(false);
  const [part, setPart] = useState<Part | null>(null);
  const [countryId, setCountryId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setMode((now) => (now === "waiting" ? (canShow3D() ? "loading" : "picture") : now));
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const usePicture = useCallback(() => setMode("picture"), []);
  const focusHeading = () => requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));

  const open = useCallback((next: Part) => {
    setPart(next);
    setCountryId(null);
    focusHeading();
  }, []);
  const openCountry = useCallback((id: string) => {
    setPart("diplomacy");
    setCountryId(id);
    focusHeading();
  }, []);
  const close = () => {
    const last = part;
    setPart(null);
    setCountryId(null);
    if (last) requestAnimationFrame(() => partButtons.current[last]?.focus({ preventScroll: true }));
  };

  const stories = topics.flatMap(({ items }) => published(items));
  const country = allCountries.find(({ id }) => id === countryId);
  const countryItems = published(countryId ? countries[countryId] : []);
  const live = mode === "live";
  const headingProps = { ref: heading, tabIndex: -1, className: "text-[1.1875rem] outline-none" };

  return (
    <div
      role="group"
      aria-label="Interactive baobab tree"
      className="relative flex min-w-0 flex-col lg:static"
      onKeyDown={(event) => event.key === "Escape" && part && close()}
    >
      {/* As wide as the screen, so the animals can run across all of it. On large
          screens it fills the whole hero, behind the words. */}
      {(mode === "loading" || live) && (
        <div className={cn("absolute inset-y-0 -inset-x-5 md:-inset-x-8 lg:inset-0 transition-opacity duration-700", !live && "opacity-0")}>
          <Fallback onError={usePicture}>
            <BaobabCanvas
              frame={frame}
              part={part}
              countryId={countryId}
              still={reduced || paused || !inView}
              jump={reduced}
              onPart={open}
              onCountry={openCountry}
              onReady={() => setMode("live")}
              onLost={usePicture}
            />
          </Fallback>
        </div>
      )}

      <div
        ref={frame}
        className="pointer-events-none relative h-[70svh] min-h-104 *:pointer-events-auto lg:h-auto lg:flex-1"
      >
        {mode !== "picture" && <DriftingLeaves done={live} />}
        <Image
          src={tree}
          alt="A baobab tree whose leaves form the shape of Africa"
          fill
          preload
          sizes="(min-width: 1024px) 58vw, 100vw"
          className={cn("pointer-events-none! object-contain transition-opacity duration-500", live && "opacity-0")}
        />
        {live && !reduced && (
          <Button
            variant="ghost"
            className="absolute right-0 top-0 z-10 size-11 p-0"
            aria-label={paused ? "Play movement" : "Pause movement"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </Button>
        )}

        {part && (
          <div
            className={cn(
              "panel bg-background/85 absolute inset-x-0 z-10 max-h-[46%] overflow-y-auto p-4 text-base sm:inset-x-[8%]",
              // Opposite the part being shown, so that part stays visible.
              part === "culture" ? "top-14 sm:top-0" : "bottom-0",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 {...headingProps}>{part === "culture" ? "Our roots are our culture" : (country?.name ?? "Every leaf has a home")}</h2>
              <Button variant="ghost" className="-mr-2 -mt-2 size-11 p-0" aria-label="Close" onClick={close}>
                <X aria-hidden="true" />
              </Button>
            </div>

            {part === "culture" &&
              (stories.length > 0 ? (
                <Items items={stories} />
              ) : (
                <p>Language, food, dance and music hold us up.</p>
              ))}

            {part === "diplomacy" && !country && (
              <>
                <p>Choose a country.</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {allCountries.map(({ id, name }) => (
                    <li key={id}>
                      <Button variant="outline" className="px-3 py-2" onClick={() => openCountry(id)}>
                        {name}
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {part === "diplomacy" && country && (
              <div className="space-y-3">
                {countryItems.length > 0 ? (
                  <Items items={countryItems} />
                ) : (
                  <p>
                    No story here yet.{" "}
                    <Link href={contributeHref} className="underline underline-offset-4">
                      Share the first
                    </Link>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="absolute bottom-2 left-2 z-20 flex gap-2">
        {parts.map(({ id, label }) => (
          <Button
            key={id}
            ref={(element) => {
              partButtons.current[id] = element;
            }}
            aria-pressed={part === id}
            className="sr-only focus-visible:not-sr-only focus-visible:min-h-11 focus-visible:px-4 focus-visible:py-2"
            onClick={() => (part === id ? close() : open(id))}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
