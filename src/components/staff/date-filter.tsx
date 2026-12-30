"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { text } from "@/i18n";
import { useListParams } from "./use-list-params";

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return iso(date);
};

/** One date filter per page, kept in the address so it survives a refresh. */
export function DateFilter() {
  const { params, update } = useListParams();
  const [open, setOpen] = useState(false);
  const [from, to] = [params.get("from") ?? "", params.get("to") ?? ""];
  const apply = (nextFrom: string, nextTo: string) => {
    update({ from: nextFrom || null, to: nextTo || null });
    setOpen(false);
  };
  const periods: [string, () => [string, string]][] = [
    [text.dates.any, () => ["", ""]],
    [text.dates.today, () => [daysFromNow(0), daysFromNow(0)]],
    [text.dates.last7, () => [daysFromNow(-6), daysFromNow(0)]],
    [text.dates.last30, () => [daysFromNow(-29), daysFromNow(0)]],
    [text.dates.next30, () => [daysFromNow(0), daysFromNow(30)]],
    [text.dates.thisYear, () => [`${new Date().getFullYear()}-01-01`, `${new Date().getFullYear()}-12-31`]],
  ];
  const label = from || to ? `${from || "..."} – ${to || "..."}` : text.dates.any;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="px-3" aria-label={`${text.dates.title}: ${label}`}>
          <CalendarRange aria-hidden="true" />
          <span className="hidden tracking-normal lg:inline">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {periods.map(([name, range]) => (
            <Button key={name} variant="outline" className="px-2 tracking-normal sm:px-2" onClick={() => apply(...range())}>
              {name}
            </Button>
          ))}
        </div>
        <form
          key={`${from}${to}`}
          className="space-y-3 border-t pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            apply(String(form.get("from")), String(form.get("to")));
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="date-from">{text.dates.from}</Label>
            <Input id="date-from" name="from" type="date" defaultValue={from} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="date-to">{text.dates.to}</Label>
            <Input id="date-to" name="to" type="date" defaultValue={to} />
          </div>
          <Button type="submit" className="w-full">{text.dates.apply}</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
