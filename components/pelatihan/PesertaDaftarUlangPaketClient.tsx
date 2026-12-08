"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IconArrowLeftFill,
  IconEyeFill,
  IconRefreshFill,
} from "@/components/icons/FilledIcons";
import { useToast } from "@/components/providers/ToastProvider";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { toUserFriendlyMessage } from "@/lib/error-messages";
import { toRoman } from "@/lib/training-schedule";

export interface DaftarUlangPaketProgramRow {
  id: string;
  programId: string;
  kelas: number;
  code: string | null;
  title: string;
  version: number;
  totalDuration: number;
  vocationalName: string | null;
  lokasiNama: string;
  tglMulaiPelatihan: string;
  totalSyncedPeserta: number;
}

interface PesertaDaftarUlangPaketClientProps {
  userRole: string;
  paket: {
    id: string;
    tahun: number;
    batch: number;
    jenisPelatihanNama: string;
    tglMulaiDaftarUlang: string;
    tglAkhirDaftarUlang: string;
    tglMulaiPelatihan: string;
    membutuhkanAssesment: boolean;
    assesmentWajib: boolean;
  };
  programs: DaftarUlangPaketProgramRow[];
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

export function PesertaDaftarUlangPaketClient({
  userRole,
  paket,
  programs,
}: PesertaDaftarUlangPaketClientProps) {
  const canSync = userRole !== "USER";
  const router = useRouter();
  const { showToast } = useToast();
  const [syncingAll, setSyncingAll] = useState(false);
  const [page, setPage] = useState(1);

  const { sort, toggleSort, sortedItems: sortedPrograms } = useTableSort(
    programs,
    {
      judul: (lp) => `${lp.title} ${lp.kelas}`,
      lokasi: (lp) => lp.lokasiNama,
      mulai: (lp) => lp.tglMulaiPelatihan,
      peserta: (lp) => lp.totalSyncedPeserta,
    }
  );

  const totalPages = Math.max(1, Math.ceil(sortedPrograms.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPrograms = sortedPrograms.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paketPelatihanId: paket.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menyinkronkan data peserta.");
      }
      showToast({
        type: "success",
        title: "Sinkronisasi Berhasil",
        message: json.message || "Data peserta daftar ulang berhasil disimpan.",
      });
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Sinkronisasi",
        message: toUserFriendlyMessage(
          error,
          "Gagal menyinkronkan data peserta dari Form Daftar Ulang."
        ),
      });
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div>
            <Link
              href="/pelatihan/peserta-daftar-ulang"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              <IconArrowLeftFill className="h-4 w-4" />
              Kembali
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Program Paket {paket.jenisPelatihanNama}
          </h1>
          <p className="text-sm text-black/70 dark:text-slate-300">
            <span className="font-semibold text-blue-800 dark:text-blue-400">
              Batch {toRoman(paket.batch)}
            </span>{" "}
            &bull; Tahun {paket.tahun} &bull; Daftar Ulang:{" "}
            {formatDate(paket.tglMulaiDaftarUlang)} s/d{" "}
            {formatDate(paket.tglAkhirDaftarUlang)}
          </p>
        </div>

        {canSync && (
          <button
            type="button"
            disabled={syncingAll}
            onClick={() => void handleSyncAll()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
          >
            <IconRefreshFill
              className={`h-4 w-4 ${syncingAll ? "animate-spin" : ""}`}
            />
            <span>
              {syncingAll ? "Menyimpan..." : "Simpan di SIMPEL"}
            </span>
          </button>
        )}
      </div>

      {/* Table Program */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-4 dark:border-slate-800">
          <h2 className="text-[15px] font-bold text-black dark:text-white">
            Daftar Program Pelatihan ({programs.length})
          </h2>
          <p className="mt-0.5 text-xs text-black/60 dark:text-slate-400">
            Tekan tombol Detail pada program untuk melihat peserta yang telah
            melakukan pendaftaran ulang.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <SortableTh
                  label="Judul Program"
                  sortKey="judul"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5 min-w-[220px]"
                />
                <SortableTh
                  label="Lokasi"
                  sortKey="lokasi"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-44 px-3 py-3.5"
                />
                <SortableTh
                  label="Mulai Pelatihan"
                  sortKey="mulai"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-36 px-3 py-3.5"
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
              {programs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada program pelatihan pada batch ini.
                  </td>
                </tr>
              ) : (
                paginatedPrograms.map((lp, idx) => (
                  <tr
                    key={lp.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-left">
                      <div className="font-semibold text-black dark:text-white">
                        {lp.title} {toRoman(lp.kelas)}
                      </div>
                      {lp.vocationalName && (
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400 mt-0.5">
                          Kejuruan: {lp.vocationalName}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {lp.lokasiNama}
                    </td>
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {formatDate(lp.tglMulaiPelatihan)}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                        {lp.totalSyncedPeserta} Peserta
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Link
                        href={`/pelatihan/peserta-daftar-ulang/${paket.id}/program/${lp.id}`}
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
          totalItems={sortedPrograms.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="program"
        />
      </div>
    </div>
  );
}
