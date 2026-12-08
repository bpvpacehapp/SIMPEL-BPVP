"use client";

import { useMemo, useState } from "react";
import { ListFilter } from "lucide-react";

export type SortDirection = "asc" | "desc";

export interface SortState<K extends string = string> {
  key: K;
  dir: SortDirection;
}

interface SortableThProps<K extends string = string> {
  label: React.ReactNode;
  sortKey: K;
  sort: SortState<K> | null;
  onSort: (key: K) => void;
  className?: string;
  align?: "left" | "center" | "right";
  title?: string;
}

export function SortableTh<K extends string = string>({
  label,
  sortKey,
  sort,
  onSort,
  className = "",
  align = "center",
  title,
}: SortableThProps<K>) {
  const isActive = sort?.key === sortKey;
  const justifyClass =
    align === "left"
      ? "justify-start"
      : align === "right"
        ? "justify-end"
        : "justify-center";

  return (
    <th
      title={title}
      className={`border-b border-slate-200 dark:border-slate-700 ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={`Urutkan berdasarkan ${typeof label === "string" ? label : sortKey}`}
        className={`group inline-flex w-full items-center ${justifyClass} gap-1.5 cursor-pointer select-none hover:text-blue-700 dark:hover:text-blue-400 transition-colors`}
      >
        <span>{label}</span>
        <span
          className={`inline-flex items-center gap-0.5 shrink-0 rounded-md border px-1.5 py-1 transition-all ${
            isActive
              ? "border-blue-300 bg-blue-50 text-blue-700 shadow-xs dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
              : "border-slate-300/90 bg-white text-slate-600 shadow-2xs group-hover:border-blue-300 group-hover:bg-blue-50/70 group-hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-300 dark:group-hover:border-blue-700 dark:group-hover:bg-blue-950/40 dark:group-hover:text-blue-300"
          }`}
        >
          <ListFilter className="h-3.5 w-3.5" />
          {isActive && (
            <span className="text-[10px] font-bold leading-none">
              {sort.dir === "asc" ? "↑" : "↓"}
            </span>
          )}
        </span>
      </button>
    </th>
  );
}

export function useTableSort<T, K extends string>(
  items: T[],
  getters: Record<K, (item: T) => string | number | boolean | Date | null | undefined>
) {
  const [sort, setSort] = useState<SortState<K> | null>(null);

  const toggleSort = (key: K) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  };

  const sortedItems = useMemo(() => {
    if (!sort) return items;
    const getter = getters[sort.key];
    if (!getter) return items;

    const factor = sort.dir === "asc" ? 1 : -1;
    return [...items].sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);

      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;

      if (va instanceof Date && vb instanceof Date) {
        return (va.getTime() - vb.getTime()) * factor;
      }
      if (typeof va === "number" && typeof vb === "number") {
        return (va - vb) * factor;
      }
      if (typeof va === "boolean" && typeof vb === "boolean") {
        return (Number(va) - Number(vb)) * factor;
      }

      return (
        String(va).localeCompare(String(vb), "id", {
          numeric: true,
          sensitivity: "base",
        }) * factor
      );
    });
  }, [items, sort, getters]);

  return { sort, toggleSort, sortedItems };
}
