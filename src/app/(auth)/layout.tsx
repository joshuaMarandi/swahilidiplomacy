import type { Metadata } from "next";
import Image from "next/image";
import logo from "@/assets/logo.png";
import { text } from "@/i18n";

export const metadata: Metadata = { title: text.auth.signIn, robots: { index: false, follow: false }, referrer: "same-origin" };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main data-staff="" className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-10">
      <Image src={logo} alt={text.app.name} loading="eager" sizes="132px" className="h-14 w-auto" />
      <div className="panel panel-feature w-full max-w-md text-base">{children}</div>
      {/* A full page load, so nothing of the staff area stays behind. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="flex min-h-11 items-center underline underline-offset-4">{text.auth.backToSite}</a>
    </main>
  );
}
