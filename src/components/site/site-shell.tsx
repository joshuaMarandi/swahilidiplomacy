import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/logo.png";
import { MobileMenu } from "@/components/site/mobile-menu";
import { NavLinks } from "@/components/site/nav-links";
import { Wordmark } from "@/components/site/wordmark";
import { Button } from "@/components/ui/button";
import { getSettings } from "@/lib/content";
import { footerNav, site } from "@/lib/site";

const footerLink =
  "inline-flex min-h-11 items-center text-muted-foreground hover:text-strong hover:underline underline-offset-4";

export async function SiteShell({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  const social = [
    { label: "Instagram", href: settings.instagram_url },
    { label: "Facebook", href: settings.facebook_url },
    { label: "LinkedIn", href: settings.linkedin_url },
    { label: "YouTube", href: settings.youtube_url },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href));

  return (
    <div className="night flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <header className="on-light sticky top-0 z-40 h-(--header-height) border-b bg-[#faf3df]">
        <div className="site-width flex h-full items-center justify-between gap-6">
          <Wordmark />
          <nav aria-label="Main" className="hidden text-base lg:block">
            <NavLinks className="flex gap-6 xl:gap-8" />
          </nav>
          <Button asChild className="hidden lg:inline-flex">
            <Link href="/get-involved">Join Us</Link>
          </Button>
          <MobileMenu />
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t border-gold/40 bg-[#071d17] text-base">
        <div className="site-width grid gap-10 py-14 md:grid-cols-[2fr_1fr_1fr]">
          <div className="space-y-5">
            <Image src={logo} alt={site.name} sizes="150px" className="logo-glow h-auto w-37.5 p-3" />
            <p className="max-w-xs text-muted-foreground">{site.tagline}</p>
          </div>
          <nav aria-label="Footer">
            <ul>
              {footerNav.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={footerLink}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {social.length > 0 && (
            <nav aria-label="Social media">
              <ul>
                {social.map(({ href, label }) => (
                  <li key={label}>
                    <a href={href} className={footerLink}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        <div className="site-width pb-8 text-sm text-muted-foreground">
          <p className="border-t pt-6">{site.status} Map shapes from Natural Earth. Antelopes based on{" "}
            <a href="https://skfb.ly/osDGE" className="underline underline-offset-4">Gazelle</a> by hendrikReyneke,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" className="underline underline-offset-4">CC BY 4.0</a>, with a new tail, skeleton and movement. Lion: 3D model by{" "}
            <a href="https://animalanimator.com" className="underline underline-offset-4">Animal Animator</a>, CC BY 4.0, simplified.
          </p>
        </div>
      </footer>
    </div>
  );
}
