"use client";

import { useCallback, useEffect, useState } from "react";
import type { Role } from "@prisma/client";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useToast } from "@/components/providers/ToastProvider";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import {
  IconCloseFill,
  IconEyeFill,
  IconPlusFill,
  IconRefreshFill,
  IconSearchFill,
  IconTrashFill,
  IconUserCircleFill,
} from "@/components/icons/FilledIcons";
import {
  InstrukturOutsourcingModal,
  type InstrukturOutsourcingRecord,
} from "./InstrukturOutsourcingModal";

interface InstrukturOutsourcingClientProps {
  userRole: Role;
}

const PAGE_SIZE = 15;

export function InstrukturOutsourcingClient({
  userRole,
}: InstrukturOutsourcingClientProps) {
  const canEdit = userRole !== "USER";
  const isSuperAdmin = userRole === "SUPER_ADMIN";
  const { showToast } = useToast();

  const [rows, setRows] = useState<InstrukturOutsourcingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("aktif");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  // Modal Tambah / Ubah
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] =
    useState<InstrukturOutsourcingRecord | null>(null);

  // Modal Konfirmasi Soft Delete
  const [deleteTarget, setDeleteTarget] =
    useState<InstrukturOutsourcingRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Restore busy state
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Modal Preview Foto Profil (lebih besar)
  const [photoPreviewTarget, setPhotoPreviewTarget] =
    useState<InstrukturOutsourcingRecord | null>(null);

  const { sort, toggleSort, sortedItems: sortedRows } = useTableSort(rows, {
    nama: (r) => r.namaLengkap,
    nik: (r) => r.nik,
    pendidikan: (r) => r.pendidikanTerakhir,
    instansi: (r) => r.asalInstansi || "",
    domisili: (r) => `${r.kabupatenNama}, ${r.provinsiNama}`,
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: statusFilter,
      });
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(
        `/api/pelatihan/instruktur-outsourcing?${qs.toString()}`,
        { cache: "no-store" }
      );
      const json = await safeParseJson<{
        message?: string;
        data?: InstrukturOutsourcingRecord[];
        pagination?: { totalPages?: number; total?: number };
      }>(res);
      if (!res.ok || !json) {
        throw new Error(
          json?.message || "Gagal memuat data Instruktur Outsourcing."
        );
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
          "Gagal memuat data Instruktur Outsourcing."
        ),
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/pelatihan/instruktur-outsourcing/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(
          json?.message || "Gagal menghapus data instruktur outsourcing."
        );
      }

      showToast({
        type: "success",
        title: "Instruktur Dihapus",
        message: json.message || "Data instruktur berhasil dihapus sementara.",
      });
      setDeleteTarget(null);
      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(
          error,
          "Gagal menghapus data instruktur outsourcing."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (row: InstrukturOutsourcingRecord) => {
    setRestoringId(row.id);
    try {
      const res = await fetch(
        `/api/pelatihan/instruktur-outsourcing/${row.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore" }),
        }
      );
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(
          json?.message || "Gagal memulihkan data instruktur outsourcing."
        );
      }

      showToast({
        type: "success",
        title: "Instruktur Dipulihkan",
        message: json.message || "Data instruktur berhasil dipulihkan.",
      });
      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memulihkan",
        message: toUserFriendlyMessage(
          error,
          "Gagal memulihkan data instruktur outsourcing."
        ),
      });
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black dark:text-slate-300">
            Pelatihan
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Instruktur Outsourcing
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
            <span>Tambah Instruktur</span>
          </button>
        )}
      </div>

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-12 items-center dark:border-slate-800">
          <div className="relative lg:col-span-8">
            <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, NIK, asal instansi, email, atau nomor HP..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-[13.5px] text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          {isSuperAdmin && (
            <div className="lg:col-span-3">
              <SearchableSelect
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val || "aktif");
                  setPage(1);
                }}
                placeholder="Status Data"
                searchable={false}
                clearable={false}
                showResetOption={false}
                options={[
                  { value: "aktif", label: "Data Aktif" },
                  { value: "terhapus", label: "Data Terhapus" },
                  { value: "semua", label: "Semua Data" },
                ]}
              />
            </div>
          )}

          <div className="lg:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => void fetchData()}
              title="Segarkan Data"
              className="inline-flex items-center justify-center h-[42px] w-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-black dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <IconRefreshFill
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <SortableTh
                  label="Instruktur"
                  sortKey="nama"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 min-w-[230px]"
                />
                <SortableTh
                  label="NIK"
                  sortKey="nik"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-40 px-3 py-3.5"
                />
                <SortableTh
                  label="Pendidikan"
                  sortKey="pendidikan"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-28 px-3 py-3.5"
                />
                <SortableTh
                  label="Asal & Alamat Instansi"
                  sortKey="instansi"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-3 py-3.5 min-w-[200px]"
                />
                <th className="border-b border-slate-200 px-3 py-3.5 dark:border-slate-700 min-w-[180px]">
                  Kontak
                </th>
                <SortableTh
                  label="Domisili"
                  sortKey="domisili"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-3 py-3.5 min-w-[200px]"
                />
                <th className="w-44 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    <IconRefreshFill className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    <span>Memuat data instruktur outsourcing...</span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada data instruktur outsourcing.
                  </td>
                </tr>
              ) : (
                sortedRows.map((r, idx) => {
                  const rowNumber = (page - 1) * PAGE_SIZE + idx + 1;
                  const isDeleted = Boolean(r.deletedAt);

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${
                        isDeleted
                          ? "bg-rose-50/40 dark:bg-rose-950/20"
                          : "odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <td className="px-3 py-3 text-center font-normal text-black dark:text-slate-200">
                        {rowNumber}
                      </td>
                      <td className="px-4 py-3 text-left">
                        <div className="flex items-center gap-3">
                          {r.fotoProfil ? (
                            <button
                              type="button"
                              onClick={() => setPhotoPreviewTarget(r)}
                              title="Klik untuk memperbesar foto profil"
                              className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 cursor-pointer ring-offset-1 transition-all hover:ring-2 hover:ring-blue-500"
                            >
                              <img
                                src={r.fotoProfil}
                                alt={r.namaLengkap}
                                className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                              />
                            </button>
                          ) : r.namaLengkap?.trim() ? (
                            <div
                              title={r.namaLengkap}
                              className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-blue-200 bg-blue-100 text-blue-800 dark:border-blue-800/60 dark:bg-blue-900/40 dark:text-blue-200 flex items-center justify-center text-sm font-bold uppercase select-none"
                            >
                              {r.namaLengkap.trim().charAt(0).toUpperCase()}
                            </div>
                          ) : (
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 flex items-center justify-center">
                              <IconUserCircleFill className="h-7 w-7 text-slate-400 dark:text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-normal text-black dark:text-slate-100 leading-snug">
                              {r.namaLengkap}
                            </div>
                            <div className="text-[11.5px] text-black/60 dark:text-slate-400 mt-0.5">
                              {r.jenisKelamin === "LAKI_LAKI"
                                ? "Laki-laki"
                                : "Perempuan"}{" "}
                              &bull; {r.agama}
                            </div>
                            {isDeleted && (
                              <span className="inline-block mt-1 rounded-md bg-rose-700 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                                Terhapus
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs font-normal text-black dark:text-slate-200">
                        {r.nik}
                      </td>
                      <td className="px-3 py-3 text-center font-normal text-black dark:text-slate-200">
                        <span className="inline-block px-2.5 py-0.5 text-xs text-black dark:text-slate-200">
                          {r.pendidikanTerakhir}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-left font-normal text-black dark:text-slate-200">
                        <div>{r.asalInstansi || "-"}</div>
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400 line-clamp-2 max-w-[240px]">
                          {r.alamatInstansi || "-"}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-left font-normal text-black dark:text-slate-200">
                        <div>{r.noHp}</div>
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400 truncate max-w-[200px]">
                          {r.email}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-left font-normal text-black dark:text-slate-200">
                        <div>
                          {r.kabupatenNama}, {r.provinsiNama}
                        </div>
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400">
                          Kec. {r.kecamatanNama}, {r.desaNama}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRow(r);
                              setFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                          >
                            <IconEyeFill className="h-3.5 w-3.5" />
                            Detail
                          </button>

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

        <div className="border-t border-slate-200 dark:border-slate-800">
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={totalFiltered}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="instruktur"
          />
        </div>
      </div>

      {/* Modal Tambah / Ubah */}
      <InstrukturOutsourcingModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={() => void fetchData()}
        editingData={editingRow}
        canEdit={canEdit}
        initialMode={editingRow ? "detail" : "add"}
      />

      {/* Modal Konfirmasi Soft Delete */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-rose-50/50 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-700 text-white">
                  <IconTrashFill className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-black dark:text-white">
                  Hapus Instruktur Outsourcing
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-black/50 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-[13px] text-black/80 dark:text-slate-300">
                Apakah Anda yakin ingin menghapus sementara (soft delete) data
                instruktur:
              </p>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3.5 border border-slate-200 dark:border-slate-700">
                <p className="text-sm font-bold text-black dark:text-white">
                  {deleteTarget.namaLengkap}
                </p>
                <p className="text-xs font-mono text-black/60 dark:text-slate-400 mt-1">
                  NIK: {deleteTarget.nik}
                </p>
              </div>
              <p className="text-xs text-black/60 dark:text-slate-400">
                Data akan dipindahkan ke daftar data terhapus dan dapat dipulihkan
                sewaktu-waktu.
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

      {/* Modal Preview Foto Profil (Ukuran Besar) */}
      {photoPreviewTarget && photoPreviewTarget.fotoProfil && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setPhotoPreviewTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-black dark:text-white truncate">
                  {photoPreviewTarget.namaLengkap}
                </h3>
                <p className="text-xs font-mono text-black/60 dark:text-slate-400">
                  NIK: {photoPreviewTarget.nik}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoPreviewTarget(null)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              <img
                src={photoPreviewTarget.fotoProfil}
                alt={photoPreviewTarget.namaLengkap}
                className="max-h-[65vh] w-auto rounded-xl object-contain shadow-md border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="flex justify-end px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setPhotoPreviewTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
