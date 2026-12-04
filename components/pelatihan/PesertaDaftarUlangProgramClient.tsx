"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  IconArrowLeftFill,
  IconCloseFill,
  IconDownloadFill,
  IconEyeFill,
  IconRefreshFill,
  IconSearchFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { useToast } from "@/components/providers/ToastProvider";
import { toUserFriendlyMessage } from "@/lib/error-messages";
import { toRoman } from "@/lib/training-schedule";
import type { DaftarUlangSubmissionItem } from "@/lib/daftar-ulang-api";

interface PesertaDaftarUlangProgramClientProps {
  userRole: string;
  paket: {
    id: string;
    tahun: number;
    batch: number;
    jenisPelatihanNama: string;
  };
  programLink: {
    id: string;
    kelas: number;
    code: string | null;
    title: string;
    vocationalName: string | null;
    totalDuration: number;
    lokasiNama: string;
  };
}

const FILE_TYPE_LABELS: Record<string, string> = {
  ijazah: "Ijazah Terakhir (PDF)",
  assesmen: "Dokumen Assesment (PDF)",
  formulirPendaftaran: "Formulir Pendaftaran (PDF)",
  screenshotInstagram: "Bukti Follow Instagram (PDF)",
};

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatWhatsapp08(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return "-";
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  if (digits.startsWith("8")) return `0${digits}`;
  return digits;
}

export function PesertaDaftarUlangProgramClient({
  userRole,
  paket,
  programLink,
}: PesertaDaftarUlangProgramClientProps) {
  const canSync = userRole !== "USER";
  const { showToast } = useToast();

  const [rows, setRows] = useState<DaftarUlangSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [sourceMode, setSourceMode] = useState<"live" | "local">("live");
  const [actualSource, setActualSource] = useState<
    "live" | "local" | "local_fallback"
  >("live");
  const [liveError, setLiveError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 25;

  const [detailTarget, setDetailTarget] =
    useState<DaftarUlangSubmissionItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<DaftarUlangSubmissionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPeserta = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        paketId: paket.id,
        paketPelatihanProgramId: programLink.id,
        q: search,
        source: sourceMode,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(
        `/api/pelatihan/peserta-daftar-ulang?${qs.toString()}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memuat data peserta.");
      }
      setRows(json.data || []);
      setTotal(json.total || 0);
      setActualSource(json.source || "live");
      setLiveError(json.liveError || null);
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memuat Peserta",
        message: toUserFriendlyMessage(
          error,
          "Gagal memuat data peserta daftar ulang."
        ),
      });
    } finally {
      setLoading(false);
    }
  }, [paket.id, programLink.id, search, sourceMode, page, showToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchPeserta();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchPeserta]);

  const handleSyncProgram = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paketPelatihanId: paket.id,
          paketPelatihanProgramId: programLink.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menyinkronkan data peserta.");
      }
      showToast({
        type: "success",
        title: "Sinkronisasi Berhasil",
        message:
          json.message || "Data peserta program berhasil disimpan ke SIMPEL.",
      });
      void fetchPeserta();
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
      setSyncing(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/pelatihan/peserta-daftar-ulang/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menghapus data peserta.");
      }
      showToast({
        type: "success",
        title: "Berhasil Dihapus",
        message:
          json.message || "Data peserta berhasil dihapus dari SIMPEL.",
      });
      setDeleteTarget(null);
      void fetchPeserta();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(
          error,
          "Gagal menghapus data peserta dari SIMPEL."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div>
            <Link
              href={`/pelatihan/peserta-daftar-ulang/${paket.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              <IconArrowLeftFill className="h-4 w-4" />
              Kembali ke Daftar Program
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
              {programLink.title} {toRoman(programLink.kelas)}
            </h1>
            <span
              className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                actualSource === "live"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : actualSource === "local_fallback"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {actualSource === "live"
                ? "Live API"
                : actualSource === "local_fallback"
                  ? "Mode Fallback Lokal"
                  : "Data Lokal SIMPEL"}
            </span>
          </div>
          <p className="text-sm text-black/70 dark:text-slate-300">
            {paket.jenisPelatihanNama} &bull; Batch {toRoman(paket.batch)}{" "}
            ({paket.tahun}) &bull; Lokasi:{" "}
            <span className="font-semibold text-black dark:text-white">
              {programLink.lokasiNama}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchPeserta()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <IconRefreshFill
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            <span>Segarkan</span>
          </button>

          {canSync && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncProgram()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <IconRefreshFill
                className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              />
              <span>
                {syncing ? "Menyimpan..." : "Simpan di SIMPEL"}
              </span>
            </button>
          )}
        </div>
      </div>

      {actualSource === "local_fallback" && liveError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          Server Form Daftar Ulang tidak terjangkau ({liveError}). Menampilkan
          data yang sudah tersimpan di database lokal SIMPEL.
        </div>
      )}

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="relative min-w-[260px] flex-1">
            <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, NIK, atau email peserta..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-[13.5px] text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            {(
              [
                { key: "live", label: "Live API" },
                { key: "local", label: "Tersimpan Lokal" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSourceMode(tab.key);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  sourceMode === tab.key
                    ? "bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <th className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-700 min-w-[180px]">
                  Nama Peserta
                </th>
                <th className="w-40 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  NIK
                </th>
                <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No. WhatsApp
                </th>
                <th className="border-b border-slate-200 px-3 py-3.5 dark:border-slate-700 min-w-[170px]">
                  Email
                </th>
                <th className="border-b border-slate-200 px-3 py-3.5 dark:border-slate-700 min-w-[180px]">
                  Domisili
                </th>
                <th className="w-40 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Waktu Daftar
                </th>
                <th className="w-32 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Status Sync
                </th>
                <th className="w-40 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    <IconRefreshFill className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                    <span>Memuat data peserta daftar ulang...</span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada peserta yang melakukan daftar ulang pada program
                    ini.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={r.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {(page - 1) * limit + idx + 1}
                    </td>
                    <td className="px-4 py-3 text-left font-semibold text-black dark:text-white">
                      {r.nama}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs text-black/80 dark:text-slate-300">
                      {r.nik}
                    </td>
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      {formatWhatsapp08(r.noWhatsapp)}
                    </td>
                    <td className="px-3 py-3 text-center text-xs text-black/75 dark:text-slate-300">
                      {r.email}
                    </td>
                    <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                      <div>{r.kabupatenNama}</div>
                      <div className="text-[11.5px] text-black/60 dark:text-slate-400">
                        {r.provinsiNama}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center text-xs text-black dark:text-slate-200">
                      {r.createdAt}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          r.isSynced
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {r.isSynced ? "Tersimpan" : "Belum Sync"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                        >
                          <IconEyeFill className="h-3.5 w-3.5" />
                          Detail
                        </button>
                        {canSync && r.isSynced && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            title="Hapus dari SIMPEL (Soft Delete)"
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-500 cursor-pointer"
                          >
                            <IconTrashFill className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalPages={totalPages}
          totalItems={total}
          pageSize={limit}
          onPageChange={setPage}
          itemLabel="peserta"
        />
      </div>

      {/* Modal Detail Peserta */}
      {detailTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-black dark:text-white">
                  Detail Peserta Daftar Ulang
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-[13px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    Nama Lengkap
                  </div>
                  <div className="mt-0.5 font-bold text-black dark:text-white">
                    {detailTarget.nama}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    NIK
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-black dark:text-white">
                    {detailTarget.nik}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    Tempat, Tanggal Lahir
                  </div>
                  <div className="mt-0.5 font-medium text-black dark:text-white">
                    {detailTarget.tempatLahir}, {detailTarget.tanggalLahir}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    Jenis Kelamin &amp; Pendidikan
                  </div>
                  <div className="mt-0.5 font-medium text-black dark:text-white">
                    {detailTarget.jenisKelamin} &bull;{" "}
                    {detailTarget.pendidikanTerakhir}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    WhatsApp / Kontak Darurat
                  </div>
                  <div className="mt-0.5 font-medium text-black dark:text-white">
                    {formatWhatsapp08(detailTarget.noWhatsapp)} /{" "}
                    {formatWhatsapp08(detailTarget.noDarurat)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                    Email
                  </div>
                  <div className="mt-0.5 font-medium text-black dark:text-white">
                    {detailTarget.email}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="text-[11px] font-semibold uppercase text-black/60 dark:text-slate-400">
                  Alamat KTP &amp; Wilayah
                </div>
                <div className="mt-1 font-medium text-black dark:text-white">
                  {detailTarget.alamatKtp}
                </div>
                <div className="mt-1 text-xs text-black/65 dark:text-slate-400">
                  Kel. {detailTarget.kelurahanNama}, Kec.{" "}
                  {detailTarget.kecamatanNama}, {detailTarget.kabupatenNama},{" "}
                  {detailTarget.provinsiNama}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-black dark:text-white">
                  Berkas Lampiran ({detailTarget.files.length})
                </div>
                {detailTarget.files.length === 0 ? (
                  <p className="text-xs text-black/60 dark:text-slate-400">
                    Tidak ada berkas terlampir.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailTarget.files.map((f) => (
                      <div
                        key={f.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-black dark:text-white">
                            {FILE_TYPE_LABELS[f.jenis] || f.jenis}
                          </div>
                          <div className="truncate text-[11px] text-black/60 dark:text-slate-400">
                            {f.namaAsli} &bull; {formatFileSize(f.ukuran)}
                          </div>
                        </div>
                        <a
                          href={`/api/pelatihan/peserta-daftar-ulang/files/${f.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          <IconDownloadFill className="h-3.5 w-3.5" />
                          Lihat PDF
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Soft Delete */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-rose-50/50 px-6 py-4 dark:border-slate-800 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-700 text-white">
                  <IconTrashFill className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-black dark:text-white">
                  Hapus Peserta Daftar Ulang
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-lg p-1 text-black/50 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-6">
              <p className="text-[13px] text-black/80 dark:text-slate-300">
                Apakah Anda yakin ingin menghapus sementara (soft delete) data
                peserta berikut dari SIMPEL?
              </p>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800">
                <p className="text-sm font-bold text-black dark:text-white">
                  {deleteTarget.nama}
                </p>
                <p className="mt-1 font-mono text-xs text-black/60 dark:text-slate-400">
                  NIK: {deleteTarget.nik}
                </p>
              </div>
              <p className="text-xs text-black/60 dark:text-slate-400">
                Data akan disembunyikan dari daftar SIMPEL namun tidak menghapus
                data asli di aplikasi Form Daftar Ulang.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleSoftDelete()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500 cursor-pointer"
              >
                <IconTrashFill className="h-3.5 w-3.5" />
                {deleting ? "Menghapus..." : "Hapus Data"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
