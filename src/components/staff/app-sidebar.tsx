"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LayoutDashboard, Settings } from "lucide-react";
import logo from "@/assets/logo.png";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import { moduleText, optionLabel, text } from "@/i18n";
import { menuGroups } from "@/staff/modules";
import { moduleIcons } from "./icons";
import { useStaff } from "./providers";

type Item = { href: string; label: string; icon: React.ReactNode; count?: number };

function MenuItem({ item, active }: { item: Item; active: boolean }) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={item.label}
        className="relative data-[active=true]:before:absolute data-[active=true]:before:inset-y-2 data-[active=true]:before:left-0 data-[active=true]:before:w-1 data-[active=true]:before:rounded-full data-[active=true]:before:bg-sidebar-primary"
      >
        <Link href={item.href} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
          {item.icon}
          <span className="flex-1 truncate">{item.label}</span>
          {Boolean(item.count) && (
            <span className="flex-none rounded-full bg-sidebar-primary px-2 py-0.5 text-xs font-semibold text-sidebar-primary-foreground group-data-[collapsible=icon]:hidden">
              {item.count}
            </span>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  const staff = useStaff();
  const path = usePathname();
  const { state, isMobile } = useSidebar();
  const current = path.split("/")[2] ?? "";

  const groups = menuGroups
    .map((key) => {
      const items: Item[] = staff.modules
        .filter(({ group }) => group === key)
        .map((config) => {
          const Icon = moduleIcons[config.icon];
          return {
            href: `/staff/${config.key}`,
            label: moduleText(config.key).title,
            icon: <Icon aria-hidden="true" />,
            count: config.count && staff.counts[config.count],
          };
        });
      if (key === "website" && staff.roles.some((role) => role === "publishing_lead" || role === "administrator")) {
        items.push({ href: "/staff/settings", label: moduleText("settings").title, icon: <Settings aria-hidden="true" /> });
      }
      return { key, items };
    })
    .filter(({ items }) => items.length > 0);
  const isCurrent = ({ href }: Item) => href === `/staff/${current}`;
  const currentGroup = groups.find(({ items }) => items.some(isCurrent))?.key ?? groups[0]?.key;

  // One group open at a time. Moving to another page opens the group it is in.
  const [choice, setChoice] = useState<{ at: string; open: string | undefined }>({ at: current, open: currentGroup });
  const open = choice.at === current ? choice.open : currentGroup;
  const iconsOnly = state === "collapsed" && !isMobile;

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="px-3 py-4">
        <Link href="/staff" aria-label={text.app.name} className="flex min-h-11 items-center gap-3 overflow-hidden rounded-md">
          <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-md bg-[#FBF7EF]">
            <Image src={logo} alt="" sizes="40px" className="h-auto w-9" />
          </span>
          <span className="truncate font-semibold group-data-[collapsible=icon]:hidden">{text.app.name}</span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-2.5">
        <nav aria-label={text.app.staff} className="space-y-2">
          <SidebarMenu>
            <MenuItem
              item={{ href: "/staff", label: text.shell.dashboard, icon: <LayoutDashboard aria-hidden="true" /> }}
              active={path === "/staff"}
            />
          </SidebarMenu>
          {groups.map(({ key, items }) => (
            <div key={key}>
              {!iconsOnly && (
                <button
                  type="button"
                  aria-expanded={open === key}
                  onClick={() => setChoice({ at: current, open: open === key ? undefined : key })}
                  className="flex min-h-11 w-full items-center justify-between rounded-md px-2 text-sm font-medium text-sidebar-primary hover:bg-sidebar-accent"
                >
                  {text.groups[key]}
                  <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open === key ? "" : "-rotate-90"}`} />
                </button>
              )}
              {(open === key || iconsOnly) && (
                <SidebarMenu>
                  {items.map((item) => (
                    <MenuItem key={item.href} item={item} active={isCurrent(item)} />
                  ))}
                </SidebarMenu>
              )}
            </div>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border px-2.5 py-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={text.shell.profile} size="lg">
              <Link href="/staff/profile">
                <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-sidebar-primary text-sm font-semibold text-sidebar-primary-foreground group-data-[collapsible=icon]:m-1.5">
                  {(staff.display_name || staff.email).slice(0, 1).toUpperCase()}
                </span>
                <span className="grid min-w-0 leading-tight">
                  <span className="truncate font-medium">{staff.display_name || staff.email}</span>
                  <span className="truncate text-xs">{staff.roles.map(optionLabel).join(", ") || text.shell.noRole}</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
