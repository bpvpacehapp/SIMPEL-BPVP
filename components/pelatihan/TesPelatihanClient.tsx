"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import {
  IconEyeFill,
  IconSearchFill,
} from "@/components/icons/FilledIcons";
import { useToast } from "@/components/providers/ToastProvider";
import { PaginationBar } from "@/components/ui/PaginationBar";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/ui/SearchableSelect";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { toRoman } from "@/lib/training-schedule";

export interface TesPelatihanPaketRow {
  id: string;
  tahun: number;
  batch: number;
  jenisPelatihanId: string;
  jenisPelatihanNama: string;
  isActive: boolean;
  durasiMenit: number;
  waktuMulai: string | null;
  waktuSelesai: string | null;
  totalSoal: number;
  totalPeserta: number;
}

const PAGE_SIZE = 15;

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

export function TesPelatihanClient({
  initialPakets,
  availablePaketOptions,
  jenisOptions,
}: {
  initialPakets: TesPelatihanPaketRow[];
  availablePaketOptions: SelectOption[];
  jenisOptions: SelectOption[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [jenisFilter, setJenisFilter] = useState("ALL");
  const [tahunFilter, setTahunFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  // Modal Tambah Paket Tes (hanya pilih paket pelatihan)
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedNewPaketId, setSelectedNewPaketId] = useState("");
  const [addingPaket, setAddingPaket] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeactivatePaket, setConfirmDeactivatePaket] =
    useState<TesPelatihanPaketRow | null>(null);

  const tahunOptions = useMemo<SelectOption[]>(() => {
    const years = Array.from(new Set(initialPakets.map((p) => p.tahun))).sort(
      (a, b) => b - a
    );
    return [
      { value: "ALL", label: "Semua Tahun" },
      ...years.map((y) => ({ value: String(y), label: String(y) })),
    ];
  }, [initialPakets]);

  const jenisFilterOptions = useMemo<SelectOption[]>(
    () => [{ value: "ALL", label: "Semua Jenis Pelatihan" }, ...jenisOptions],
    [jenisOptions]
  );

  const filteredPakets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialPakets.filter((p) => {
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
  }, [initialPakets, search, tahunFilter, jenisFilter]);

  const { sort, toggleSort, sortedItems: sortedPakets } = useTableSort(
    filteredPakets,
    {
      jenis: (p) => p.jenisPelatihanNama,
      batch: (p) => p.batch,
      jadwal: (p) => p.waktuMulai ?? "",
      soal: (p) => p.totalSoal,
      peserta: (p) => p.totalPeserta,
      status: (p) => (p.isActive ? 1 : 0),
    }
  );

  const totalPages = Math.max(1, Math.ceil(sortedPakets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPakets = sortedPakets.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleAddPaketTes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNewPaketId) return;
    setAddingPaket(true);
    try {
      const res = await fetch("/api/pelatihan/tes-pelatihan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paketPelatihanId: selectedNewPaketId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal menambahkan paket.");
      showToast({
        type: "success",
        title: "Paket Ditambahkan",
        message: json.message,
      });
      setAddModalOpen(false);
      setSelectedNewPaketId("");
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menambahkan Paket",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setAddingPaket(false);
    }
  };

  const executeToggleActive = async (paket: TesPelatihanPaketRow) => {
    setTogglingId(paket.id);
    try {
      const res = await fetch(
        `/api/pelatihan/tes-pelatihan/${paket.id}/config`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isActive: !paket.isActive,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal mengubah status.");
      showToast({
        type: "success",
        title: !paket.isActive ? "Paket Diaktifkan" : "Paket Dinonaktifkan",
        message: json.message,
      });
      setConfirmDeactivatePaket(null);
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Mengubah Status",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleClick = (paket: TesPelatihanPaketRow) => {
    if (paket.isActive) {
      setConfirmDeactivatePaket(paket);
      return;
    }
    void executeToggleActive(paket);
  };

  return (
    <div className="space-y-6">
      {/* Header konsisten dengan menu Pelatihan lainnya */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[12.5px] font-semibold uppercase tracking-wide text-black dark:text-slate-300">
            Pelatihan
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Tes Pelatihan
          </h1>
          <p className="mt-1 text-[13px] text-black/65 dark:text-slate-400">
            Tambahkan paket pelatihan secara manual, aktifkan tes, dan kelola
            soal, jadwal, serta data peserta melalui halaman detail.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Paket Tes</span>
        </button>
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
                  label="Paket Pelatihan"
                  sortKey="jenis"
                  sort={sort}
                  onSort={toggleSort}
                  align="left"
                />
                <SortableTh
                  label="Batch / Tahun"
                  sortKey="batch"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortableTh
                  label="Jadwal"
                  sortKey="jadwal"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortableTh
                  label="Soal"
                  sortKey="soal"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortableTh
                  label="Peserta"
                  sortKey="peserta"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortableTh
                  label="Aktifkan Soal"
                  sortKey="status"
                  sort={sort}
                  onSort={toggleSort}
                />
                <th className="border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginatedPakets.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-slate-500"
                  >
                    Belum ada paket pelatihan yang ditambahkan ke Tes Pelatihan.
                    Klik <strong>Tambah Paket Tes</strong> untuk menambahkan
                    secara manual.
                  </td>
                </tr>
              ) : (
                paginatedPakets.map((paket, idx) => (
                  <tr
                    key={paket.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <td className="px-3 py-3.5 text-center font-medium text-slate-600 dark:text-slate-400">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-3 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {paket.jenisPelatihanNama}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <span className="font-semibold">
                        Batch {toRoman(paket.batch)}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {paket.tahun}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-center text-xs text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center rounded-full bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 font-semibold text-blue-700 dark:text-blue-300">
                        {paket.durasiMenit} Menit
                      </span>
                      {paket.waktuMulai || paket.waktuSelesai ? (
                        <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                          <div>Buka: {formatDateTime(paket.waktuMulai)}</div>
                          <div>Tutup: {formatDateTime(paket.waktuSelesai)}</div>
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] text-slate-400">
                          Belum diatur
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {paket.totalSoal} Soal
                      </div>
                      {paket.totalSoal === 0 && (
                        <span className="mt-0.5 inline-flex items-center rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-semibold">
                          Kosong
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-center font-semibold text-slate-900 dark:text-white">
                      {paket.totalPeserta}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={paket.isActive}
                        aria-label={
                          paket.isActive
                            ? `Nonaktifkan ${paket.jenisPelatihanNama}`
                            : `Aktifkan ${paket.jenisPelatihanNama}`
                        }
                        disabled={togglingId === paket.id}
                        onClick={() => handleToggleClick(paket)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 disabled:opacity-50 ${
                          paket.isActive
                            ? "bg-emerald-600"
                            : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                            paket.isActive ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <Link
                        href={`/pelatihan/tes-pelatihan/${paket.id}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <IconEyeFill className="h-3.5 w-3.5" />
                        <span>Detail</span>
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
        />
      </div>

      {/* Modal Tambah Paket Tes (hanya pilih paket pelatihan) */}
      <Dialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-4">
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">
                Tambah Paket Pelatihan ke Tes
              </DialogTitle>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddPaketTes} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Pilih Paket Pelatihan
                </label>
                <SearchableSelect
                  value={selectedNewPaketId}
                  onChange={setSelectedNewPaketId}
                  options={availablePaketOptions}
                  placeholder="Cari dan pilih paket pelatihan..."
                  emptyText="Semua paket pelatihan sudah ditambahkan."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addingPaket || !selectedNewPaketId}
                  className="rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {addingPaket ? "Menambahkan..." : "Tambahkan"}
                </button>
              </div>
            </form>
          </DialogPanel>
        </div>
      </Dialog>
      {/* Modal Konfirmasi Nonaktifkan Paket */}
      <Dialog
        open={Boolean(confirmDeactivatePaket)}
        onClose={() => setConfirmDeactivatePaket(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">
              Batalkan Aktivasi Paket Tes?
            </DialogTitle>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Apakah Anda yakin ingin menonaktifkan{" "}
              <strong className="text-slate-900 dark:text-white">
                {confirmDeactivatePaket?.jenisPelatihanNama}
              </strong>
              ? Paket ini tidak akan muncul di halaman tes online peserta.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(togglingId)}
                onClick={() => setConfirmDeactivatePaket(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(togglingId)}
                onClick={() =>
                  confirmDeactivatePaket &&
                  executeToggleActive(confirmDeactivatePaket)
                }
                className="rounded-xl bg-rose-600 text-white px-4 py-2 text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {togglingId ? "Memproses..." : "Ya, Nonaktifkan"}
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </div>
  );
}
