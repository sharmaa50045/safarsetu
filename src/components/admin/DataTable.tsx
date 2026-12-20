import { ArrowUpDown, Download, Inbox, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toCsvString } from '../../utils/adminReports.ts';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  csvValue?: (row: T) => unknown;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T extends { id: string }> {
  rows: T[];
  columns: DataTableColumn<T>[];
  loading?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  filterSlot?: ReactNode;
  actionsSlot?: ReactNode;
  bulkActions?: { label: string; onClick: (ids: string[]) => void; destructive?: boolean }[];
  exportFilename?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onSort?: (key: string, dir: 'asc' | 'desc') => void;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  loading = false,
  searchPlaceholder = 'Search records...',
  searchValue = '',
  onSearchChange,
  filterSlot,
  actionsSlot,
  bulkActions,
  exportFilename,
  emptyTitle = 'No matching records',
  emptySubtitle = 'Adjust your filters or add a new item to get started.',
  page = 1,
  totalPages = 1,
  onPageChange,
  onSort,
}: DataTableProps<T>) {
  const [selected, setSelected] = useState<string[]>([]);
  const [sortState, setSortState] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);

  const allSelected = rows.length > 0 && selected.length === rows.length;
  const toggleAll = () => {
    setSelected(allSelected ? [] : rows.map((r) => r.id));
  };
  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSort = (key: string) => {
    const dir = sortState?.key === key && sortState.dir === 'asc' ? 'desc' : 'asc';
    setSortState({ key, dir });
    onSort?.(key, dir);
  };

  const handleExportCsv = () => {
    const exportCols = columns.filter((c) => c.csvValue);
    const csv = toCsvString(
      exportCols.map((c) => c.label),
      rows.map((r) => exportCols.map((c) => c.csvValue!(r))),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFilename || 'safarsetu-export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canExport = Boolean(exportFilename && columns.some((c) => c.csvValue) && rows.length > 0);

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1B30] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {onSearchChange && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#101D35] pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-700/30"
              />
            </div>
          )}
          {filterSlot}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selected.length > 0 && bulkActions && (
            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{selected.length} selected</span>
              {bulkActions.map((ba) => (
                <button
                  key={ba.label}
                  type="button"
                  onClick={() => {
                    ba.onClick(selected);
                    setSelected([]);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    ba.destructive
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {ba.label}
                </button>
              ))}
            </div>
          )}
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          )}
          {actionsSlot}
        </div>
      </div>

      {/* Table body */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0C1628] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {bulkActions && bulkActions.length > 0 && (
                <th className="w-10 px-4 py-2.5">
                  <input type="checkbox" aria-label="Select all rows" checked={allSelected} onChange={toggleAll} className="rounded border-slate-300" />
                </th>
              )}
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-2.5 font-semibold whitespace-nowrap ${col.align === 'right' ? 'text-right' : 'text-left'}`}>
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      {col.label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={columns.length + (bulkActions?.length ? 1 : 0)} className="px-4 py-3">
                    <div className="h-5 w-full rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  </td>
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (bulkActions?.length ? 1 : 0)} className="px-4 py-12 text-center">
                  <Inbox className="h-7 w-7 mx-auto text-slate-400 mb-2" />
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">{emptyTitle}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{emptySubtitle}</p>
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  {bulkActions && bulkActions.length > 0 && (
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${row.id}`}
                        checked={selected.includes(row.id)}
                        onChange={() => toggleOne(row.id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-2.5 ${col.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}>
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && onPageChange && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
          <span className="tabular-nums">Page {page} of {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
