"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { columnVisibilityFeature, createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Columns3, Ellipsis, FileSpreadsheet, ListFilter, Printer, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fieldLabel, moduleText, optionLabel, text } from "@/i18n";
import { cn } from "@/lib/utils";
import { deleteRecord, exportRows } from "@/staff/actions";
import { modules, type ModuleConfig, type ModuleKey } from "@/staff/modules";
import type { Row } from "@/staff/values";
import { ConfirmDialog } from "./confirm-button";
import { useListParams } from "./use-list-params";
import { CellValue, plain } from "./value";

const features = tableFeatures({ columnVisibilityFeature });
const helper = createColumnHelper<typeof features, Row>();

type Props = { moduleKey: string; rows: Row[]; count: number; page: number; pageSize: number };

export function DataTable({ moduleKey, rows, count, page, pageSize }: Props) {
  const config = modules[moduleKey as ModuleKey] as ModuleConfig;
  const words = moduleText(moduleKey);
  const router = useRouter();
  const { params, update, pending } = useListParams();
  const [exporting, startExport] = useTransition();
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});

  const columns = useMemo(
    () => helper.columns(config.columns.map((column) =>
      helper.accessor((row: Row) => row[column.key], { id: column.key, header: fieldLabel(column.key) }))),
    [config],
  );
  const table = useTable({ features, columns, data: rows, state: { columnVisibility }, onColumnVisibilityChange: setColumnVisibility });

  const query = params.size ? `?${params}` : "";
  const href = (row: Row, edit = false) => {
    const next = new URLSearchParams(params);
    if (edit) next.set("edit", "1");
    return `/staff/${moduleKey}/${row.id}${next.size ? `?${next}` : ""}`;
  };
  const filters = config.filters ?? [];
  const active = [
    ...(params.get("q") ? [{ key: "q", label: `${text.actions.search}: ${params.get("q")}` }] : []),
    ...filters.filter(({ key }) => params.get(`f_${key}`)).map(({ key }) => ({
      key: `f_${key}`, label: `${fieldLabel(key)}: ${optionLabel(params.get(`f_${key}`)!)}`,
    })),
  ];
  const sort = params.get("sort");
  const descending = params.get("dir") === "desc";
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const definition = (key: string) => config.columns.find((column) => column.key === key)!;
  const phoneClass = (key: string) => (definition(key).phone ? "" : "hidden md:table-cell print:table-cell");

  const excel = () =>
    startExport(async () => {
      try {
        const result = await exportRows(moduleKey, Object.fromEntries(params));
        if (!result.ok) return void toast.error(result.message);
        const { default: writeExcelFile } = await import("write-excel-file/browser");
        const visible = config.columns.filter(({ key }) => columnVisibility[key] !== false);
        await writeExcelFile(
          [
            visible.map(({ key }) => ({ value: fieldLabel(key), fontWeight: "bold" as const })),
            ...result.rows.map((row) => visible.map((column) => ({ value: plain(row, column), type: String }))),
          ],
          { columns: visible.map(() => ({ width: 26 })) },
        ).toFile(`${moduleKey}.xlsx`);
        if (result.partial) toast.warning(text.table.tooMany);
      } catch {
        toast.error(text.toast.failed);
      }
    });

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <form
          role="search"
          key={params.get("q") ?? ""}
          className="relative w-full sm:w-72"
          onSubmit={(event) => {
            event.preventDefault();
            update({ q: String(new FormData(event.currentTarget).get("q")).trim() || null });
          }}
        >
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
          <Input name="q" type="search" enterKeyHint="search" aria-label={text.actions.search} placeholder={text.actions.search} defaultValue={params.get("q") ?? ""} className="pl-9" />
        </form>
        {filters.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline"><ListFilter aria-hidden="true" />{text.actions.filter}</Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="space-y-4">
              {filters.map(({ key, options }) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={`filter-${key}`}>{fieldLabel(key)}</Label>
                  <NativeSelect id={`filter-${key}`} value={params.get(`f_${key}`) ?? ""} onChange={(event) => update({ [`f_${key}`]: event.target.value || null })}>
                    <NativeSelectOption value="">{text.table.all}</NativeSelectOption>
                    {options.map((option) => <NativeSelectOption key={option} value={option}>{optionLabel(option)}</NativeSelectOption>)}
                  </NativeSelect>
                </div>
              ))}
            </PopoverContent>
          </Popover>
        )}
        <div className="flex flex-1 flex-wrap justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="hidden px-3 sm:px-3 md:inline-flex"><Columns3 aria-hidden="true" />{text.actions.columns}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table.getAllLeafColumns().filter(({ id }) => id !== config.title).map((column) => (
                <DropdownMenuCheckboxItem key={column.id} className="min-h-11" checked={column.getIsVisible()} onSelect={(event) => event.preventDefault()} onCheckedChange={(checked) => column.toggleVisibility(checked === true)}>
                  {fieldLabel(column.id)}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" className="px-3 sm:px-3" disabled={exporting || count === 0} onClick={excel}>
            <FileSpreadsheet aria-hidden="true" />{text.actions.excel}
          </Button>
          <Button asChild variant="ghost" className="px-3 sm:px-3">
            <a href={`/staff/print/${moduleKey}${query}`} target="_blank"><Printer aria-hidden="true" />{text.actions.pdf}</a>
          </Button>
        </div>
      </div>

      {config.statuses && (
        <div role="group" aria-label={fieldLabel(config.statusField!)} className="no-print flex gap-2 overflow-x-auto p-1 -mx-1">
          {["", ...config.statuses].map((status) => {
            const on = (params.get("status") ?? "") === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={on}
                onClick={() => update({ status: status || null })}
                className={cn("min-h-11 flex-none rounded-full border px-4 text-sm font-medium", on ? "border-transparent bg-primary text-primary-foreground" : "hover:bg-accent")}
              >
                {status ? optionLabel(status) : text.table.all}
              </button>
            );
          })}
        </div>
      )}

      {active.length > 0 && (
        <ul className="no-print flex flex-wrap gap-2">
          {active.map(({ key, label }) => (
            <li key={key}>
              <button type="button" aria-label={text.table.removeFilter(label)} onClick={() => update({ [key]: null })} className="flex min-h-11 items-center gap-2 rounded-full bg-secondary px-4 text-sm text-secondary-foreground">
                {label}<X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
          <li>
            <Button variant="ghost" onClick={() => update(Object.fromEntries(active.map(({ key }) => [key, null])))}>{text.actions.clear}</Button>
          </li>
        </ul>
      )}

      {rows.length === 0 ? (
        <p className="rounded-lg border bg-card px-6 py-14 text-center text-muted-foreground">
          {params.size > 0 ? text.table.noMatch : words.empty}
        </p>
      ) : (
        <div className={cn("max-h-[70svh] overflow-auto rounded-lg border bg-card print:max-h-none print:overflow-visible", pending && "opacity-60")} aria-busy={pending}>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">{words.title}</caption>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map(({ id }) => {
                    const on = sort === id;
                    return (
                      <th key={id} scope="col" aria-sort={on ? (descending ? "descending" : "ascending") : undefined} className={cn("sticky top-0 z-10 border-b bg-muted px-4 text-sm font-medium", phoneClass(id))}>
                        {definition(id).sortable ? (
                          <button type="button" aria-label={text.table.sort(fieldLabel(id))} onClick={() => update({ sort: id, dir: on && !descending ? "desc" : null })} className="flex min-h-11 items-center gap-1.5 hover:underline">
                            {fieldLabel(id)}
                            {on && (descending ? <ArrowDown aria-hidden="true" className="size-4" /> : <ArrowUp aria-hidden="true" className="size-4" />)}
                          </button>
                        ) : (
                          fieldLabel(id)
                        )}
                      </th>
                    );
                  })}
                  <th scope="col" className="no-print sticky top-0 z-10 w-14 border-b bg-muted"><span className="sr-only">{text.table.actions}</span></th>
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((item) => {
                const row = item.original;
                return (
                <tr
                  key={item.id}
                  className="cursor-pointer border-b last:border-0 hover:bg-accent/60"
                  onClick={(event) => {
                    // Links and buttons inside the row look after themselves.
                    if (!(event.target as Element).closest("a, button, [role=menuitem]")) router.push(href(row), { scroll: false });
                  }}
                >
                  {item.getVisibleCells().map(({ column }) => (
                    <td key={column.id} className={cn("max-w-80 px-4 py-3", phoneClass(column.id))}>
                      {column.id === config.title ? (
                        <Link href={href(row)} scroll={false} prefetch={false} className="line-clamp-2 font-medium text-strong hover:underline">
                          {plain(row, definition(column.id)) || String(row.email ?? row.id)}
                        </Link>
                      ) : (
                        <span className="line-clamp-2"><CellValue row={row} column={definition(column.id)} /></span>
                      )}
                    </td>
                  ))}
                  <td className="no-print w-14 pr-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="size-11 p-0 sm:p-0" aria-label={`${text.actions.more}: ${row[config.title] || row.id}`}>
                          <Ellipsis aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild className="min-h-11"><Link href={href(row)} scroll={false}>{text.actions.open}</Link></DropdownMenuItem>
                        {config.edit && <DropdownMenuItem asChild className="min-h-11"><Link href={href(row, true)} scroll={false}>{text.actions.edit}</Link></DropdownMenuItem>}
                        {config.delete && <DropdownMenuItem className="min-h-11" onSelect={() => setDeleting(row)}>{text.actions.delete}</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {count > 0 && (
        <nav aria-label={text.table.pages} className="no-print flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" role="status">{text.table.found(count)}</p>
          {pages > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" disabled={page <= 1} onClick={() => update({ page: page > 2 ? String(page - 1) : null })}>{text.actions.previous}</Button>
              <span className="text-sm">{text.table.page(page, pages)}</span>
              <Button variant="outline" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>{text.actions.next}</Button>
            </div>
          )}
        </nav>
      )}

      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          danger
          title={text.confirm.deleteTitle(String(deleting[config.title] || deleting.id))}
          description={text.confirm.deleteText}
          action={text.actions.delete}
          done={text.toast.deleted}
          run={() => deleteRecord(moduleKey, String(deleting.id))}
          then={() => router.refresh()}
        />
      )}
    </div>
  );
}
