"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  IconEyeFill,
  IconSearchFill,
} from "@/components/icons/FilledIcons";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { toRoman } from "@/lib/training-schedule";

export interface DaftarUlangPaketRow {
  id: string;
  tahun: number;
  batch: number;
  jenisPelatihanId: string;
  jenisPelatihanNama: string;
  tglMulaiDaftarUlang: string;
  tglAkhirDaftarUlang: string;
  tglMulaiPelatihan: string;
  membutuhkanAssesment: boolean;
  assesmentWajib: boolean;
  totalPrograms: number;
  totalSyncedPeserta: number;
}

interface PesertaDaftarUlangClientProps {
  pakets: DaftarUlangPaketRow[];
  jenisOptions: SelectOption[];
}

const PAGE_SIZE = 15;

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
}

export function PesertaDaftarUlangClient({
  pakets,
  jenisOptions,
}: PesertaDaftarUlangClientProps) {
  const [search, setSearch] = useState("");
  const [tahunFilter, setTahunFilter] = useState("ALL");
  const [jenisFilter, setJenisFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const tahunOptions = useMemo<SelectOption[]>(() => {
    const years = Array.from(new Set(pakets.map((p) => p.tahun))).sort(
      (a, b) => b - a
    );
    return [
      { value: "ALL", label: "Semua Tahun" },
      ...years.map((y) => ({ value: String(y), label: String(y) })),
    ];
  }, [pakets]);

  const jenisFilterOptions = useMemo<SelectOption[]>(
    () => [{ value: "ALL", label: "Semua Jenis Pelatihan" }, ...jenisOptions],
    [jenisOptions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pakets.filter((p) => {
      if (tahunFilter !== "ALL" && String(p.tahun) !== tahunFilter) return false;
      if (jenisFilter !== "ALL" && p.jenisPelatihanId !== jenisFilter) {
        return false;
      }
      if (q) {
        const label =
          `${p.jenisPelatihanNama} batch ${toRoman(p.batch)} ${p.tahun}`.toLowerCase();
        if (!label.includes(q)) return false;
      }
      return true;
    });
  }, [pakets, search, tahunFilter, jenisFilter]);

  const { sort, toggleSort, sortedItems: sortedPakets } = useTableSort(
    filtered,
    {
      jenis: (p) => p.jenisPelatihanNama,
      batch: (p) => p.batch,
      tahun: (p) => p.tahun,
      daftarUlang: (p) => p.tglMulaiDaftarUlang,
      programs: (p) => p.totalPrograms,
      peserta: (p) => p.totalSyncedPeserta,
    }
  );

  const totalPages = Math.max(1, Math.ceil(sortedPakets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPakets = sortedPakets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black dark:text-slate-300">
            Pelatihan
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Peserta Daftar Ulang
          </h1>
          <p className="mt-1 text-[13px] text-black/65 dark:text-slate-400">
            Pilih paket pelatihan untuk melihat daftar program dan peserta yang
            telah melakukan pendaftaran ulang.
          </p>
        </div>
      </div>

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-12 items-center dark:border-slate-800">
          <div className="relative lg:col-span-6">
            <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari jenis pelatihan, batch, atau tahun..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-[13.5px] text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div className="lg:col-span-3">
            <SearchableSelect
              value={jenisFilter}
              onChange={(val) => {
                setJenisFilter(val || "ALL");
                setPage(1);
              }}
              options={jenisFilterOptions}
              placeholder="Jenis Pelatihan"
              searchable={false}
              clearable={false}
              showResetOption={false}
            />
          </div>

          <div className="lg:col-span-3">
            <SearchableSelect
              value={tahunFilter}
              onChange={(val) => {
                setTahunFilter(val || "ALL");
                setPage(1);
              }}
              options={tahunOptions}
              placeholder="Tahun"
              searchable={false}
              clearable={false}
              showResetOption={false}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <SortableTh
                  label="Jenis Pelatihan"
                  sortKey="jenis"
                  sort={sort}
                  onSort={toggleSort}
                  align="left"
                  className="px-4 py-3.5 min-w-[200px]"
                />
                <SortableTh
                  label="Batch"
                  sortKey="batch"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-28 px-3 py-3.5"
                />
                <SortableTh
                  label="Tahun"
                  sortKey="tahun"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-24 px-3 py-3.5"
                />
                <SortableTh
                  label="Periode Daftar Ulang"
                  sortKey="daftarUlang"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 min-w-[210px]"
                />
                <SortableTh
                  label="Program"
                  sortKey="programs"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-32 px-3 py-3.5"
                />
                <SortableTh
                  label="Tersimpan Lokal"
                  sortKey="peserta"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-40 px-3 py-3.5"
                />
                <th className="w-32 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Tidak ada paket pelatihan yang sesuai.
                  </td>
                </tr>
              ) : (
                paginatedPakets.map((p, idx) => (
                  <tr
                    key={p.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-left">
                      <div className="font-semibold text-black dark:text-white">
                        {p.jenisPelatihanNama}
                      </div>
                      <div className="text-[11.5px] text-black/60 dark:text-slate-400">
                        Mulai Pelatihan: {formatDate(p.tglMulaiPelatihan)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-blue-800 dark:text-blue-300">
                      Batch {toRoman(p.batch)}
                    </td>
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {p.tahun}
                    </td>
                    <td className="px-4 py-3 text-center text-black dark:text-slate-200">
                      {formatDate(p.tglMulaiDaftarUlang)} s/d{" "}
                      {formatDate(p.tglAkhirDaftarUlang)}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-black dark:text-slate-200">
                      {p.totalPrograms} Program
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        {p.totalSyncedPeserta} Peserta
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link
                        href={`/pelatihan/peserta-daftar-ulang/${p.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <IconEyeFill className="h-3.5 w-3.5" />
                        Detail
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          totalPages={totalPages}
          totalItems={sortedPakets.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="paket"
        />
      </div>
    </div>
  );
}
