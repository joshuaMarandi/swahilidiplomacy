import { notFound } from "next/navigation";
import { PrintNow } from "@/components/staff/print-now";
import { plain } from "@/components/staff/value";
import { fieldLabel, moduleText, text } from "@/i18n";
import { allRows, EXPORT_LIMIT } from "@/staff/data";
import { getModule } from "@/staff/session";

/** The whole filtered list on A4. "Save as PDF" in the print window makes the file. */
export default async function PrintPage({ params, searchParams }: PageProps<"/staff/print/[module]">) {
  const { module } = await params;
  const found = await getModule(module);
  if (!found) notFound();
  const { config } = found;
  const rows = await allRows(config, await searchParams);
  return (
    <main data-staff="" className="p-6 print:p-0">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-xl">{text.app.name}: {moduleText(module).title}</h1>
        <PrintNow />
      </div>
      {rows.length >= EXPORT_LIMIT && <p>{text.table.tooMany}</p>}
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr>{config.columns.map(({ key }) => <th key={key} scope="col" className="border-b-2 py-2 pr-3">{fieldLabel(key)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row.id)} className="border-b align-top">
              {config.columns.map((column) => <td key={column.key} className="max-w-60 break-words py-2 pr-3">{plain(row, column)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
