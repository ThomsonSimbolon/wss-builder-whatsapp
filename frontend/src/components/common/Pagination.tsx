'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

type PaginationProps = {
  page: number;
  total: number;
  limit: number;
  onPageChange: (newPage: number) => void;
};

export function Pagination({ page, total, limit, onPageChange }: PaginationProps) {
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="flex items-center justify-between border-t border-line bg-white px-5 py-4">
      <div className="text-xs text-ink/60">
        Menampilkan <span className="font-semibold text-ink">{start}</span>-
        <span className="font-semibold text-ink">{end}</span> dari{' '}
        <span className="font-semibold text-ink">{total}</span> data
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink/75 hover:bg-surface disabled:pointer-events-none disabled:opacity-40 transition-colors"
        >
          <ChevronLeft size={16} />
        </button>

        <span className="text-xs text-ink/70">
          Halaman <span className="font-semibold text-ink">{page}</span> dari{' '}
          <span className="font-semibold text-ink">{totalPages}</span>
        </span>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink/75 hover:bg-surface disabled:pointer-events-none disabled:opacity-40 transition-colors"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
