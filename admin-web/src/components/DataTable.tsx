import { ArrowUpDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  type DataTableAction,
  DataTableRowActions,
} from "./DataTableRowActions";
import { SkeletonBlock } from "./Feedback";

export interface DataTableColumn<T> {
  readonly key: string;
  readonly label: string;
  readonly sortValue?: (row: T) => string | number;
  readonly render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  getSearchText,
  searchPlaceholder = "Search...",
  filterSlot,
  rowActions,
  isLoading = false,
  emptyTitle = "Nothing to display",
  emptyMessage = "No matching records were found.",
  pageSize = 8,
  testId,
}: {
  readonly rows: readonly T[];
  readonly columns: readonly DataTableColumn<T>[];
  readonly getRowKey: (row: T) => string;
  readonly getSearchText?: (row: T) => string;
  readonly searchPlaceholder?: string;
  readonly filterSlot?: React.ReactNode;
  readonly rowActions?: (row: T) => readonly DataTableAction[];
  readonly isLoading?: boolean;
  readonly emptyTitle?: string;
  readonly emptyMessage?: string;
  readonly pageSize?: number;
  readonly testId?: string;
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuKey) return;
    const close = () => setOpenMenuKey(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !getSearchText) return rows;
    return rows.filter((r) => getSearchText(r).toLowerCase().includes(q));
  }, [getSearchText, rows, search]);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const extract = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = extract(a);
      const bv = extract(b);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [columns, filtered, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [pageSize, safePage, sorted],
  );

  function toggleSort(key: string) {
    setPage(1);
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  return (
    <div className="hc-card hc-form" data-testid={testId}>
      {getSearchText || filterSlot ? (
        <div className="hc-page-head">
          {getSearchText ? (
            <input
              type="search"
              className="hc-input"
              aria-label={searchPlaceholder}
              data-testid={testId ? `${testId}-search` : "datatable-search"}
              style={{ maxWidth: 280 }}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          ) : (
            <span />
          )}
          {filterSlot}
        </div>
      ) : null}

      {isLoading ? (
        <div
          data-testid={testId ? `${testId}-skeleton` : "datatable-skeleton"}
          className="hc-form"
        >
          {[1, 2, 3, 4].map((n) => (
            <SkeletonBlock key={n} height={28} />
          ))}
        </div>
      ) : paged.length === 0 ? (
        <div
          data-testid={testId ? `${testId}-empty` : "datatable-empty"}
          style={{
            padding: "28px 16px",
            textAlign: "center",
            color: "var(--hc-text-secondary)",
          }}
        >
          <div style={{ fontWeight: 700, color: "var(--hc-text-primary)" }}>
            {emptyTitle}
          </div>
          <div style={{ fontSize: 13, marginTop: 4 }}>{emptyMessage}</div>
        </div>
      ) : (
        <div className="hc-table-wrap">
          <table className="hc-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key}>
                    {c.sortValue ? (
                      <button
                        type="button"
                        className="hc-btn hc-btn-ghost"
                        style={{
                          padding: "2px 6px",
                          fontSize: 12,
                          border: "none",
                        }}
                        data-testid={`sort-${c.key}`}
                        onClick={() => toggleSort(c.key)}
                      >
                        <span>{c.label}</span>
                        <ArrowUpDown size={12} />
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
                {rowActions ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => {
                const key = getRowKey(row);
                return (
                  <tr key={key}>
                    {columns.map((c) => (
                      <td key={c.key}>{c.render(row)}</td>
                    ))}
                    {rowActions ? (
                      <td>
                        <DataTableRowActions
                          rowKey={key}
                          actions={rowActions(row)}
                          isOpen={openMenuKey === key}
                          onToggle={() =>
                            setOpenMenuKey((p) => (p === key ? null : key))
                          }
                          onClose={() => setOpenMenuKey(null)}
                        />
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && sorted.length > pageSize ? (
        <div
          className="hc-page-head"
          style={{ fontSize: 13, color: "var(--hc-text-secondary)" }}
        >
          <span>
            Page {safePage} of {totalPages} ({sorted.length} records)
          </span>
          <div className="hc-row">
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              disabled={safePage <= 1}
              data-testid="datatable-prev"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            <button
              type="button"
              className="hc-btn hc-btn-secondary"
              disabled={safePage >= totalPages}
              data-testid="datatable-next"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
