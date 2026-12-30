"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ExternalLink, LogOut, Moon, PanelLeft, Plus, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { moduleText, optionLabel, text } from "@/i18n";
import { signOut } from "@/staff/actions";
import { clearDrafts } from "./record-form";
import { modules, type ModuleConfig, type ModuleKey } from "@/staff/modules";
import { DateFilter } from "./date-filter";
import { useStaff, useTitle } from "./providers";

const iconButton = "size-11 p-0 sm:p-0";

export function TopBar() {
  const staff = useStaff();
  const { toggleSidebar } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const override = useTitle();
  const section = usePathname().split("/")[2];
  const words = section ? moduleText(section) : undefined;
  const config = section && Object.hasOwn(modules, section) ? (modules[section as ModuleKey] as ModuleConfig) : null;
  const title = override ?? words?.title ?? text.shell.dashboard;
  const creatable = staff.modules.filter(({ create }) => create);
  const waiting = staff.modules.flatMap((item) => (item.count && staff.counts[item.count] ? [{ item, count: staff.counts[item.count] }] : []));
  const total = waiting.reduce((sum, { count }) => sum + count, 0);

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 flex-none items-center gap-1 border-b bg-background/80 px-2 backdrop-blur-md md:px-4">
      <Button variant="ghost" className={iconButton} aria-label={text.shell.toggleMenu} onClick={toggleSidebar}>
        <PanelLeft aria-hidden="true" />
      </Button>
      <Separator orientation="vertical" className="mr-2 h-6!" />
      <div className="min-w-0 flex-1 leading-tight">
        <nav aria-label={text.shell.breadcrumb} className="truncate text-xs text-muted-foreground">
          {section ? <Link href="/staff" className="hover:underline">{text.shell.dashboard}</Link> : text.app.staff}
          {override && words && (
            <> / <Link href={`/staff/${section}`} className="hover:underline">{words.title}</Link></>
          )}
        </nav>
        <Tooltip>
          <TooltipTrigger asChild>
            <h1 className="truncate text-base tracking-normal">{title}</h1>
          </TooltipTrigger>
          {words?.about && !override && <TooltipContent side="bottom" align="start">{words.about}</TooltipContent>}
        </Tooltip>
      </div>

      {config?.dateField && !override && <DateFilter />}

      {creatable.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className={iconButton} aria-label={text.shell.quickCreate}>
              <Plus aria-hidden="true" className="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {creatable.map(({ key }) => (
              <DropdownMenuItem key={key} asChild className="min-h-11">
                <Link href={`/staff/${key}/new`}>{text.record.formTitleNew(moduleText(key).one)}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <Button
        variant="ghost"
        className={`${iconButton} hidden sm:inline-flex`}
        aria-label={text.shell.theme}
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      >
        <Moon aria-hidden="true" className="dark:hidden" />
        <Sun aria-hidden="true" className="hidden dark:block" />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className={`${iconButton} relative`} aria-label={`${text.shell.notifications}: ${total}`}>
            <Bell aria-hidden="true" />
            {total > 0 && (
              <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-gold px-1 text-center text-xs font-semibold leading-5 tracking-normal text-[#143C32]">
                {total > 99 ? "99+" : total}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>{text.shell.notifications}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {waiting.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">{text.shell.noNotifications}</p>}
          {waiting.map(({ item, count }) => (
            <DropdownMenuItem key={item.key} asChild className="min-h-11 justify-between">
              <Link href={`/staff/${item.key}?status=${item.statuses![0]}`}>
                {item.count === "submissions" ? text.dashboard.newMessages : text.dashboard.newContributions}
                <span className="font-semibold">{count}</span>
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className={iconButton} aria-label={text.shell.account}>
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-primary font-semibold tracking-normal text-primary-foreground">
              {(staff.display_name || staff.email).slice(0, 1).toUpperCase()}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>
            <span className="block truncate">{staff.display_name || staff.email}</span>
            <span className="block text-xs font-normal text-muted-foreground">
              {staff.roles.map(optionLabel).join(", ") || text.shell.noRole}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="min-h-11">
            <Link href="/staff/profile"><UserRound aria-hidden="true" />{text.shell.profile}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 sm:hidden" onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            <Moon aria-hidden="true" />{text.shell.theme}
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-11">
            <a href="/" target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{text.shell.website}</a>
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => { clearDrafts(); void signOut(); }}>
            <LogOut aria-hidden="true" />{text.actions.signOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
