interface AdminPaginationBarProps {
  page: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function AdminPaginationBar({
  page,
  totalItems,
  pageSize = 20,
  itemLabel = 'items',
  onPageChange,
}: AdminPaginationBarProps) {
  if (totalItems <= pageSize) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-200 text-xs">
      <span className="font-semibold text-slate-600 tabular-nums">
        Showing {startIdx}–{endIdx} of {totalItems} {itemLabel} (20/page)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          Prev
        </button>
        <span className="px-2 font-extrabold text-slate-900 tabular-nums">
          Page {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}
