import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import { site } from "@/lib/site";
import "./globals.css";

// Published changes appear within five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
  robots: site.indexable ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#FAF3DF" };

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={dmSans.variable}>
      <body>{children}</body>
    </html>
  );
}
