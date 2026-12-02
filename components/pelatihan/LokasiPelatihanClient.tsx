"use client";

import { useCallback, useEffect, useState } from "react";
import {
  IconPlusFill,
  IconSearchFill,
  IconRefreshFill,
  IconEyeFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useToast } from "@/components/providers/ToastProvider";
import { toUserFriendlyMessage } from "@/lib/error-messages";
import {
  LokasiPelatihanModal,
  type LokasiPelatihanRow,
} from "@/components/pelatihan/LokasiPelatihanModal";

interface LokasiPelatihanClientProps {
  userRole: string;
}

const PAGE_SIZE = 15;

export function LokasiPelatihanClient({
  userRole,
}: LokasiPelatihanClientProps) {
  const canEdit = userRole !== "USER";
  const isSuperAdmin = userRole === "SUPER_ADMIN";
  const { showToast } = useToast();

  const [rows, setRows] = useState<LokasiPelatihanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("aktif");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState<LokasiPelatihanRow | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<LokasiPelatihanRow | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        status: statusFilter,
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/pelatihan/lokasi-pelatihan?${qs}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat daftar lokasi pelatihan.");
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
          "Gagal memuat daftar lokasi pelatihan."
        ),
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const handleOpenAdd = () => {
    setSelectedRow(null);
    setModalOpen(true);
  };

  const handleOpenDetail = (row: LokasiPelatihanRow) => {
    setSelectedRow(row);
    setModalOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/pelatihan/lokasi-pelatihan/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menghapus lokasi pelatihan.");
      }
      showToast({
        type: "success",
        title: "Lokasi Dihapus",
        message: `Lokasi "${deleteTarget.namaLokasi}" berhasil dihapus.`,
      });
      setDeleteTarget(null);
      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kesalahan saat menghapus lokasi pelatihan."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (row: LokasiPelatihanRow) => {
    setRestoringId(row.id);
    try {
      const res = await fetch(`/api/pelatihan/lokasi-pelatihan/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memulihkan lokasi pelatihan.");
      }
      showToast({
        type: "success",
        title: "Lokasi Dipulihkan",
        message: `Lokasi "${row.namaLokasi}" berhasil dipulihkan.`,
      });
      void fetchData();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memulihkan",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kesalahan saat memulihkan lokasi pelatihan."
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
            Lokasi Pelatihan
          </h1>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
          >
            <IconPlusFill className="h-4 w-4" />
            <span>Tambah Lokasi</span>
          </button>
        )}
      </div>

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-12 items-center dark:border-slate-800">
          <div
            className={`relative ${
              isSuperAdmin ? "lg:col-span-8" : "lg:col-span-11"
            }`}
          >
            <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama lokasi, provinsi, kabupaten, atau alamat..."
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
                <th className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-700 min-w-[200px]">
                  Nama Lokasi
                </th>
                <th className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-700 min-w-[200px]">
                  Provinsi &amp; Kabupaten
                </th>
                <th className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-700 min-w-[220px]">
                  Alamat Lengkap
                </th>
                <th className="w-44 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Koordinat
                </th>
                <th className="w-44 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    <IconRefreshFill className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    <span>Memuat data lokasi pelatihan...</span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada data lokasi pelatihan.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const isDeleted = Boolean(row.deletedAt);
                  const rowNumber = (page - 1) * PAGE_SIZE + idx + 1;

                  return (
                    <tr
                      key={row.id}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-black dark:text-white">
                            {row.namaLokasi}
                          </span>
                          {isDeleted && (
                            <span className="rounded-md bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                              Terhapus
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-normal text-black dark:text-slate-200">
                        <div>{row.kabupatenNama}</div>
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400">
                          {row.provinsiNama}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-normal text-black dark:text-slate-200">
                        <div className="mx-auto line-clamp-2 max-w-[260px]">
                          {row.alamatLengkap || "-"}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs font-normal text-black dark:text-slate-200">
                        {row.latitude !== null && row.longitude !== null
                          ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}`
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(row)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                          >
                            <IconEyeFill className="h-3.5 w-3.5" />
                            Detail
                          </button>

                          {isDeleted ? (
                            isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleRestore(row)}
                                disabled={restoringId === row.id}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                              >
                                <IconRefreshFill
                                  className={`h-3.5 w-3.5 ${
                                    restoringId === row.id ? "animate-spin" : ""
                                  }`}
                                />
                                Pulihkan
                              </button>
                            )
                          ) : (
                            canEdit && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(row)}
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

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[13px] text-black dark:border-slate-800 dark:text-slate-300">
          <div>
            Menampilkan{" "}
            <span className="font-semibold">{rows.length}</span> dari{" "}
            <span className="font-semibold">{totalFiltered}</span> data
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-black transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Sebelumnya
            </button>
            <span className="px-2 text-[12.5px] font-semibold">
              Halaman {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-black transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      <LokasiPelatihanModal
        open={modalOpen}
        initialData={selectedRow}
        readOnly={!canEdit || Boolean(selectedRow?.deletedAt)}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          showToast({
            type: "success",
            title: selectedRow ? "Lokasi Diperbarui" : "Lokasi Ditambahkan",
            message: selectedRow
              ? "Lokasi pelatihan berhasil diperbarui."
              : "Lokasi pelatihan baru berhasil ditambahkan.",
          });
          void fetchData();
        }}
      />

      {/* Modal Konfirmasi Soft Delete */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-black dark:text-white">
              Hapus Lokasi Pelatihan?
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-black/75 dark:text-slate-300">
              Lokasi{" "}
              <span className="font-semibold text-black dark:text-white">
                {deleteTarget.namaLokasi}
              </span>{" "}
              akan dihapus sementara (soft delete) dan dapat dipulihkan kembali
              oleh Super Admin.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
