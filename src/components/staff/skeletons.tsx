import { Skeleton } from "@/components/ui/skeleton";

const repeat = (count: number, item: (index: number) => React.ReactNode) => Array.from({ length: count }, (_, i) => item(i));

export function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="flex gap-2"><Skeleton className="h-11 w-64" /><Skeleton className="h-11 w-24" /></div>
      <div className="space-y-px rounded-lg border">{repeat(9, (i) => <Skeleton key={i} className="h-13 rounded-none" />)}</div>
    </div>
  );
}

export function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5 p-5">
      {repeat(5, (i) => <div key={i} className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-11" /></div>)}
    </div>
  );
}

export function RecordSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4 p-5">
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-24" />
      {repeat(6, (i) => <div key={i} className="flex gap-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-5 flex-1" /></div>)}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{repeat(4, (i) => <Skeleton key={i} className="h-28" />)}</div>
      <Skeleton className="h-64" />
    </div>
  );
}
