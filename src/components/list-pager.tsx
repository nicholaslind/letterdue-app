import { Button } from "@/components/ui/button";

export const LIST_PAGE_SIZE = 10;

export function pageOf<T>(rows: T[], page: number) {
  const start = Math.max(0, (page - 1) * LIST_PAGE_SIZE);
  return rows.slice(start, start + LIST_PAGE_SIZE);
}

export function ListPager({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / LIST_PAGE_SIZE));
  if (total <= LIST_PAGE_SIZE) return null;
  const start = (page - 1) * LIST_PAGE_SIZE + 1;
  const end = Math.min(total, page * LIST_PAGE_SIZE);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span>
        {start}–{end} of {total}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
