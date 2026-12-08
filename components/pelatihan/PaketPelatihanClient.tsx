"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Role } from "@prisma/client";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { useToast } from "@/components/providers/ToastProvider";
import { toUserFriendlyMessage } from "@/lib/error-messages";
import { toRoman } from "@/lib/training-schedule";
import {
  IconCloseFill,
  IconEyeFill,
  IconPlusFill,
  IconRefreshFill,
  IconSearchFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import {
  PaketPelatihanModal,
  type PaketPelatihanRecord,
} from "./PaketPelatihanModal";

interface PaketPelatihanClientProps {
  userRole: Role;
}

const PAGE_SIZE = 15;

function formatDate(iso?: string | null): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
}

export function PaketPelatihanClient({ userRole }: PaketPelatihanClientProps) {
  const canEdit = userRole !== "USER";
  const isSuperAdmin = userRole === "SUPER_ADMIN";
  const { showToast } = useToast();

  const currentYear = new Date().getFullYear();

  // Data & Filters
  const [rows, setRows] = useState<PaketPelatihanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("aktif");
  const [tahunFilter, setTahunFilter] = useState<string>("ALL");
  const [jenisFilter, setJenisFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  // Options for Jenis Pelatihan combobox
  const [jenisOptions, setJenisOptions] = useState<SelectOption[]>([]);

  // Modal Tambah / Edit
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<PaketPelatihanRecord | null>(null);

  // Modal Soft Delete
  const [deleteTarget, setDeleteTarget] = useState<PaketPelatihanRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Busy state untuk pemulihan
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const { sort, toggleSort, sortedItems: sortedRows } = useTableSort(rows, {
    jenis: (r) => r.jenisPelatihan?.jenisPelatihan || "",
    batch: (r) => r.batch,
    tahun: (r) => r.tahun,
    mulai: (r) => r.tglMulaiPelatihan,
    jp: (r) => r.jamPelatihanPerHari,
    sabtu: (r) => Boolean(r.sabtuMasuk),
    program: (r) => r._count?.programs ?? 0,
  });

  // Fetch daftar Jenis Pelatihan untuk pilihan combobox
  useEffect(() => {
    async function loadJenisOptions() {
      try {
        const res = await fetch("/api/jenis-pelatihan?status=aktif&limit=500", {
          cache: "no-store",
        });
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          const opts: SelectOption[] = json.data.map(
            (item: { id: string; jenisPelatihan: string }) => ({
              value: item.id,
              label: item.jenisPelatihan,
            })
          );
          setJenisOptions(opts);
        }
      } catch (err) {
        console.error("Gagal memuat jenis pelatihan:", err);
      }
    }
    void loadJenisOptions();
  }, []);

  // Fetch data paket pelatihan
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: statusFilter,
      });

      if (search.trim()) qs.set("search", search.trim());
      if (tahunFilter && tahunFilter !== "ALL") qs.set("tahun", tahunFilter);
      if (jenisFilter && jenisFilter !== "ALL") qs.set("jenisPelatihanId", jenisFilter);

      const res = await fetch(`/api/pelatihan/paket-pelatihan?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat data Paket Pelatihan.");
      }

      setRows(json.data || []);
      setTotalPages(json.pagination?.totalPages || 1);
      setTotalFiltered(json.pagination?.total || 0);
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memuat Data",
        message: toUserFriendlyMessage(
          error,
          "Gagal memuat data Paket Pelatihan."
        ),
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, tahunFilter, jenisFilter, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchData]);

  // Soft Delete Handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${deleteTarget.id}`,
        {
          method: "DELETE",
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menghapus Paket Pelatihan.");
      }

      showToast({
        type: "success",
        title: "Paket Pelatihan Dihapus",
        message: json.message,
      });

      setDeleteTarget(null);
      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(
          error,
          "Gagal menghapus Paket Pelatihan."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  // Restore Handler
  const handleRestore = async (row: PaketPelatihanRecord) => {
    setRestoringId(row.id);
    try {
      const res = await fetch(`/api/pelatihan/paket-pelatihan/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memulihkan Paket Pelatihan.");
      }

      showToast({
        type: "success",
        title: "Paket Pelatihan Dipulihkan",
        message: json.message,
      });

      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memulihkan",
        message: toUserFriendlyMessage(
          error,
          "Gagal memulihkan Paket Pelatihan."
        ),
      });
    } finally {
      setRestoringId(null);
    }
  };

  const statusOptions: SelectOption[] = [
    { value: "aktif", label: "Data Aktif" },
    { value: "terhapus", label: "Data Terhapus" },
    { value: "semua", label: "Semua Data" },
  ];

  const tahunOptions: SelectOption[] = [
    { value: "ALL", label: "Semua Tahun" },
    { value: String(currentYear), label: `Tahun ${currentYear}` },
    { value: String(currentYear - 1), label: `Tahun ${currentYear - 1}` },
    { value: String(currentYear - 2), label: `Tahun ${currentYear - 2}` },
    { value: String(currentYear + 1), label: `Tahun ${currentYear + 1}` },
  ];

  const filterJenisOptions: SelectOption[] = [
    { value: "ALL", label: "Semua Jenis Pelatihan" },
    ...jenisOptions,
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black dark:text-slate-300">
            Pelatihan
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Paket Pelatihan
          </h1>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setEditingRow(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
          >
            <IconPlusFill className="h-4 w-4" />
            <span>Tambah Paket Pelatihan</span>
          </button>
        )}
      </div>

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-12 items-center dark:border-slate-800">
          {/* Pencarian */}
          <div className="relative lg:col-span-4">
            <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari jenis pelatihan..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-[13.5px] text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          {/* Filter Jenis Pelatihan */}
          <div className="lg:col-span-3">
            <SearchableSelect
              value={jenisFilter}
              onChange={(val) => {
                setJenisFilter(val);
                setPage(1);
              }}
              options={filterJenisOptions}
              placeholder="Filter Jenis Pelatihan"
              searchPlaceholder="Cari jenis pelatihan..."
              searchable
              clearable={false}
              showResetOption={false}
            />
          </div>

          {/* Filter Tahun */}
          <div className="lg:col-span-2">
            <SearchableSelect
              value={tahunFilter}
              onChange={(val) => {
                setTahunFilter(val);
                setPage(1);
              }}
              options={tahunOptions}
              placeholder="Filter Tahun"
              searchable={false}
              clearable={false}
              showResetOption={false}
            />
          </div>

          {/* Filter Status */}
          {isSuperAdmin && (
            <div className="lg:col-span-2">
              <SearchableSelect
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                options={statusOptions}
                placeholder="Status Data"
                searchable={false}
                clearable={false}
                showResetOption={false}
              />
            </div>
          )}

          {/* Tombol Refresh */}
          <div className="lg:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => void fetchData()}
              title="Segarkan Data"
              className="inline-flex items-center justify-center h-[42px] w-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-black dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <IconRefreshFill className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Tabel Data dengan Sub-Kolom */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              {/* Baris Header 1 */}
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 font-bold text-black dark:bg-slate-800 dark:text-white text-center">
                <th className="px-4 py-3.5 w-14 text-center border-b border-slate-200 dark:border-slate-700">No</th>
                <SortableTh
                  label="Jenis Pelatihan"
                  sortKey="jenis"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 min-w-[220px]"
                />
                <SortableTh
                  label="Batch"
                  sortKey="batch"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 w-28"
                />
                <SortableTh
                  label="Tahun"
                  sortKey="tahun"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 w-24"
                />
                <SortableTh
                  label="Mulai Pelatihan"
                  sortKey="mulai"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 min-w-[140px]"
                />
                <SortableTh
                  label="JP / Hari"
                  sortKey="jp"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 w-24"
                />
                <SortableTh
                  label="Sabtu Masuk"
                  sortKey="sabtu"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 w-28"
                />
                <SortableTh
                  label="Program"
                  sortKey="program"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 w-28"
                />
                <th className="px-4 py-3.5 w-44 text-center border-b border-slate-200 dark:border-slate-700">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-black/60 dark:text-slate-400">
                    <IconRefreshFill className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    <span>Memuat data paket pelatihan...</span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-black/60 dark:text-slate-400">
                    Belum ada data paket pelatihan.
                  </td>
                </tr>
              ) : (
                sortedRows.map((r, idx) => {
                  const rowNumber = (page - 1) * PAGE_SIZE + idx + 1;
                  const isDeleted = Boolean(r.deletedAt);
                  const programCount = r._count?.programs ?? 0;

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${
                        isDeleted
                          ? "bg-rose-50/40 dark:bg-rose-950/20"
                          : "odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      {/* No */}
                      <td className="px-4 py-3 text-center text-black dark:text-slate-200 font-normal">
                        {rowNumber}
                      </td>

                      {/* Jenis Pelatihan */}
                      <td className="px-4 py-3 text-left">
                        <div className="font-normal text-black dark:text-slate-100 leading-snug">
                          {r.jenisPelatihan?.jenisPelatihan || "-"}
                        </div>
                        {isDeleted && (
                          <span className="inline-block mt-1 text-[10.5px] font-semibold text-white bg-rose-700 px-2 py-0.5 rounded-md">
                            Terhapus
                          </span>
                        )}
                      </td>

                      {/* Batch */}
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 px-2.5 py-0.5 font-medium text-xs">
                          Batch {toRoman(r.batch)}
                        </span>
                      </td>

                      {/* Tahun */}
                      <td className="px-4 py-3 text-center font-normal text-black dark:text-slate-200">
                        {r.tahun}
                      </td>

                      {/* Mulai Pelatihan */}
                      <td className="px-4 py-3 text-center font-normal text-black dark:text-slate-200">
                        {formatDate(r.tglMulaiPelatihan)}
                      </td>

                      {/* JP / Hari */}
                      <td className="px-4 py-3 text-center font-normal">
                        <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-black dark:text-slate-200">
                          {r.jamPelatihanPerHari} JP
                        </span>
                      </td>

                      {/* Sabtu Masuk */}
                      <td className="px-4 py-3 text-center">
                        {r.sabtuMasuk ? (
                          <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300">
                            Masuk
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Libur
                          </span>
                        )}
                      </td>

                      {/* Jumlah Program */}
                      <td className="px-4 py-3 text-center font-normal text-black dark:text-slate-200">
                        <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-medium text-black dark:text-slate-200">
                          {programCount}
                        </span>
                      </td>

                      {/* Aksi (Dengan Ikon + Teks Konsisten) */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            href={`/pelatihan/paket-pelatihan/${r.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                          >
                            <IconEyeFill className="h-3.5 w-3.5" />
                            Detail
                          </Link>

                          {isDeleted ? (
                            isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleRestore(r)}
                                disabled={restoringId === r.id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                              >
                                <IconRefreshFill
                                  className={`h-3.5 w-3.5 ${
                                    restoringId === r.id ? "animate-spin" : ""
                                  }`}
                                />
                                Pulihkan
                              </button>
                            )
                          ) : (
                            canEdit && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(r)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <IconTrashFill className="h-3.5 w-3.5" />
                                Hapus
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="border-t border-slate-200 dark:border-slate-800">
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={totalFiltered}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="paket pelatihan"
          />
        </div>
      </div>

      {/* Modal Tambah / Edit */}
      <PaketPelatihanModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => void fetchData()}
        editingData={editingRow}
        jenisOptions={jenisOptions}
      />

      {/* Modal Konfirmasi Soft Delete */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-rose-50/50 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
                <IconTrashFill className="h-5 w-5" />
                <h3 className="text-sm font-bold">Hapus Paket Pelatihan</h3>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-black/50 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-black/75 dark:text-slate-300">
                Apakah Anda yakin ingin menghapus sementara (soft delete) paket pelatihan:
              </p>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3.5 border border-slate-200 dark:border-slate-700">
                <p className="text-sm font-bold text-black dark:text-white">
                  {deleteTarget.jenisPelatihan?.jenisPelatihan || "-"}
                </p>
                <p className="text-xs text-black/60 dark:text-slate-400 mt-1">
                  Batch {toRoman(deleteTarget.batch)} &bull; Tahun {deleteTarget.tahun}
                </p>
              </div>
              <p className="text-[11.5px] text-black/60 dark:text-slate-400">
                Data akan dipindahkan ke status data terhapus dan dapat dipulihkan sewaktu-waktu.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 px-4 py-2 text-[13px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                <IconTrashFill className="h-4 w-4" />
                <span>{deleting ? "Menghapus..." : "Ya, Hapus Sementara"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
