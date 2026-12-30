"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Staff } from "@/staff/session";
import { moduleList, type ModuleConfig } from "@/staff/modules";

const PermissionContext = createContext<Staff | null>(null);

/** Who is signed in and what they may do, loaded once by the layout. */
export function PermissionProvider({ staff, children }: { staff: Staff; children: React.ReactNode }) {
  return <PermissionContext.Provider value={staff}>{children}</PermissionContext.Provider>;
}

export function useStaff() {
  const staff = useContext(PermissionContext);
  if (!staff) throw new Error("useStaff needs a PermissionProvider.");
  const can = (config: ModuleConfig) => config.roles.some((role) => staff.roles.includes(role));
  return { ...staff, can, modules: moduleList.filter(can) };
}

type Title = string | null;
const TitleContext = createContext<{ title: Title; setTitle: (title: Title) => void }>({ title: null, setTitle: () => {} });
export const useTitle = () => useContext(TitleContext).title;

/** Sends the page title to the top bar. On the page it draws only the action buttons. */
export function PageHeader({ title, children }: { title?: string; children?: React.ReactNode }) {
  const { setTitle } = useContext(TitleContext);
  useEffect(() => {
    setTitle(title ?? null);
    return () => setTitle(null);
  }, [title, setTitle]);
  return children ? <div className="no-print flex flex-wrap justify-end gap-2">{children}</div> : null;
}

export function StaffProviders({ children }: { children: React.ReactNode }) {
  const [title, setTitle] = useState<Title>(null);
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="staff-theme" disableTransitionOnChange>
      <TooltipProvider>
        <TitleContext.Provider value={{ title, setTitle }}>{children}</TitleContext.Provider>
        <Toaster position="top-center" />
      </TooltipProvider>
    </ThemeProvider>
  );
}
