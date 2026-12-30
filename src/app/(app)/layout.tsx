import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AppSidebar } from "@/components/staff/app-sidebar";
import { OfflineBanner } from "@/components/staff/offline-banner";
import { ProgressBar } from "@/components/staff/progress-bar";
import { PermissionProvider, StaffProviders } from "@/components/staff/providers";
import { TopBar } from "@/components/staff/top-bar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { text } from "@/i18n";
import { getStaff } from "@/staff/session";

export const metadata: Metadata = {
  title: { default: text.app.staff, template: `%s | ${text.app.staff}` },
  description: text.app.description,
  robots: { index: false, follow: false },
  manifest: "/staff.webmanifest",
};

const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const [staff, store] = await Promise.all([getStaff(), cookies()]);
  return (
    <StaffProviders>
      <PermissionProvider staff={staff}>
        <SidebarProvider defaultOpen={store.get("sidebar_state")?.value !== "false"} data-staff="" className={mono.variable}>
          <Suspense><ProgressBar /></Suspense>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-60 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
            {text.shell.skip}
          </a>
          <AppSidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <OfflineBanner />
            <main id="main" tabIndex={-1} className="flex-1 p-4 outline-none md:p-6 print:p-0">
              <div className="mx-auto max-w-350 space-y-6">{children}</div>
            </main>
          </div>
        </SidebarProvider>
      </PermissionProvider>
    </StaffProviders>
  );
}
