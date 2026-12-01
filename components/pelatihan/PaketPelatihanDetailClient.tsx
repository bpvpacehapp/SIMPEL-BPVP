"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { useToast } from "@/components/providers/ToastProvider";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import {
  IconArrowLeftFill,
  IconCheckCircleFill,
  IconCloseFill,
  IconEditFill,
  IconEyeFill,
  IconPlusFill,
  IconRefreshFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import {
  PaketPelatihanModal,
  type PaketPelatihanRecord,
} from "./PaketPelatihanModal";

export interface LocalProglatOption {
  id: string;
  code: string | null;
  title: string;
  version: number;
  totalModules: number;
  totalDuration: number;
  type: string | null;
  publishedAt: string | null;
}

export interface LinkedPaketProgram {
  id: string;
  paketPelatihanId: string;
  programId: string;
  createdAt: string;
  program: LocalProglatOption & {
    vocationalName: string | null;
  };
}

interface VersionCheckPrompt {
  currentProgram: {
    id: string;
    code: string | null;
    title: string;
    version: number;
  };
  latestSource: "local" | "api";
  latestProgram: {
    id: string;
    code: string | null;
    title: string;
    version: number;
    totalModules: number;
    totalDuration: number;
    publishedAt: string | null;
  };
}

interface PaketPelatihanDetailClientProps {
  userRole: Role;
  paket: PaketPelatihanRecord;
  initialPrograms: LinkedPaketProgram[];
  localProglatOptions: LocalProglatOption[];
  jenisOptions: SelectOption[];
}

function formatDate(iso?: string | null): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
}

export function PaketPelatihanDetailClient({
  userRole,
  paket,
  initialPrograms,
  localProglatOptions,
  jenisOptions,
}: PaketPelatihanDetailClientProps) {
  const canEdit = userRole !== "USER";
  const router = useRouter();
  const { showToast } = useToast();

  const [linkedPrograms, setLinkedPrograms] =
    useState<LinkedPaketProgram[]>(initialPrograms);
  const [editModalOpen, setEditModalOpen] = useState(false);

  // Modal Tambah Program ke Batch
  const [addOpen, setAddOpen] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [checkingVersion, setCheckingVersion] = useState(false);

  // Modal Konfirmasi Versi Program
  const [versionPrompt, setVersionPrompt] = useState<VersionCheckPrompt | null>(
    null
  );
  const [submittingConfirm, setSubmittingConfirm] = useState(false);

  // Hapus program dari batch
  const [deleteTarget, setDeleteTarget] = useState<LinkedPaketProgram | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const alreadyLinkedIds = useMemo(
    () => new Set(linkedPrograms.map((lp) => lp.programId)),
    [linkedPrograms]
  );

  const availableSelectOptions = useMemo<SelectOption[]>(() => {
    return localProglatOptions
      .filter((p) => !alreadyLinkedIds.has(p.id))
      .map((p) => ({
        value: p.id,
        label: `${p.code ? `[${p.code}] ` : ""}${p.title} (v${p.version})`,
      }));
  }, [localProglatOptions, alreadyLinkedIds]);

  const reloadPrograms = async () => {
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${paket.id}/programs`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setLinkedPrograms(json.data || []);
      }
    } catch {
      // Abaikan
    }
  };

  const handleCheckAndAddProgram = async () => {
    if (!selectedProgramId) {
      showToast({
        type: "error",
        title: "Program Belum Dipilih",
        message: "Pilih program pelatihan lokal terlebih dahulu.",
      });
      return;
    }

    setCheckingVersion(true);
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${paket.id}/programs`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            programId: selectedProgramId,
            mode: "check",
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menambahkan program ke batch.");
      }

      if (json.needsConfirmation) {
        setVersionPrompt({
          currentProgram: json.currentProgram,
          latestSource: json.latestSource,
          latestProgram: json.latestProgram,
        });
        return;
      }

      showToast({
        type: "success",
        title: "Program Ditambahkan",
        message: json.message,
      });
      setAddOpen(false);
      setSelectedProgramId("");
      await reloadPrograms();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menambahkan Program",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kendala saat memeriksa program. Silakan coba lagi."
        ),
      });
    } finally {
      setCheckingVersion(false);
    }
  };

  const handleConfirmVersionChoice = async (
    choice: "use_existing" | "use_latest"
  ) => {
    if (!versionPrompt) return;
    setSubmittingConfirm(true);
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${paket.id}/programs`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            programId: versionPrompt.currentProgram.id,
            mode: choice,
            latestProgramId: versionPrompt.latestProgram.id,
            latestSource: versionPrompt.latestSource,
          }),
        }
      );
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(json?.message || "Gagal menyimpan pilihan program.");
      }

      showToast({
        type: "success",
        title: "Program Ditambahkan",
        message: json.message || "Program berhasil ditambahkan ke batch.",
      });

      setVersionPrompt(null);
      setAddOpen(false);
      setSelectedProgramId("");
      await reloadPrograms();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menambahkan Program",
        message: toUserFriendlyMessage(
          error,
          "Gagal menambahkan program ke batch. Silakan coba lagi."
        ),
      });
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const handleRemoveProgram = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${paket.id}/programs/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(json?.message || "Gagal menghapus program dari batch.");
      }

      showToast({
        type: "success",
        title: "Program Dihapus",
        message: json.message || "Program berhasil dihapus dari batch.",
      });
      setDeleteTarget(null);
      await reloadPrograms();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(
          error,
          "Gagal menghapus program dari batch. Silakan coba lagi."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tombol Kembali */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div>
            <Link
              href="/pelatihan/paket-pelatihan"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              <IconArrowLeftFill className="h-4 w-4" />
              Kembali
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Detail Paket Pelatihan
          </h1>
          <p className="text-sm text-black/70 dark:text-slate-300">
            {paket.jenisPelatihan?.jenisPelatihan} &bull;{" "}
            <span className="font-semibold text-blue-800 dark:text-blue-400">
              Batch {paket.batch}
            </span>{" "}
            &bull; Tahun {paket.tahun}
          </p>
        </div>

        {canEdit && !paket.deletedAt && (
          <button
            type="button"
            onClick={() => {
              setSelectedProgramId("");
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-800 px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
          >
            <IconPlusFill className="h-4 w-4" />
            Tambah Program Pelatihan
          </button>
        )}
      </div>

      {/* Card 1: Rincian Lengkap Jadwal & Ketentuan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-[15px] font-bold text-black dark:text-white">
            Rincian Jadwal & Ketentuan Batch
          </h2>
          {canEdit && !paket.deletedAt && (
            <button
              type="button"
              onClick={() => setEditModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-blue-800 transition-colors hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
            >
              <IconEditFill className="h-3.5 w-3.5" />
              Ubah
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Pendaftaran
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {formatDate(paket.tglMulaiPendaftaran)} s/d{" "}
              {formatDate(paket.tglAkhirPendaftaran)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Jadwal Tes Tulis
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {paket.tglMulaiTesTulis
                ? `${formatDate(paket.tglMulaiTesTulis)} s/d ${formatDate(
                    paket.tglAkhirTesTulis
                  )}`
                : "Tidak Dilaksanakan"}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Jadwal Tes Wawancara
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {paket.tglMulaiTesWawancara
                ? `${formatDate(paket.tglMulaiTesWawancara)} s/d ${formatDate(
                    paket.tglAkhirTesWawancara
                  )}`
                : "Tidak Dilaksanakan"}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Tanggal Pengumuman
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {formatDate(paket.tglPengumuman)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Daftar Ulang
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {formatDate(paket.tglMulaiDaftarUlang)} s/d{" "}
              {formatDate(paket.tglAkhirDaftarUlang)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Mulai Pelatihan
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {formatDate(paket.tglMulaiPelatihan)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Jam Pelatihan / Hari
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {paket.jamPelatihanPerHari} JP / hari
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Sabtu Masuk
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {paket.sabtuMasuk ? "Ya (Sabtu Masuk)" : "Tidak (Libur)"}
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Daftar Program Pelatihan dalam Batch */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-black dark:text-white">
              Daftar Program Pelatihan ({linkedPrograms.length})
            </h2>
            <p className="text-xs text-black/60 dark:text-slate-400 mt-0.5">
              Program pelatihan lokal yang terdaftar pada Batch {paket.batch} Tahun{" "}
              {paket.tahun}.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Kode Program
                </th>
                <th className="border-b border-slate-200 px-4 py-3.5 text-center dark:border-slate-700">
                  Judul Program
                </th>
                <th className="w-24 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Versi
                </th>
                <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Modul & Durasi
                </th>

                <th className="w-48 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {linkedPrograms.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada program pelatihan yang ditambahkan ke batch ini.
                  </td>
                </tr>
              ) : (
                linkedPrograms.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70"
                  >
                    <td className="px-3 py-3 text-center font-normal text-black dark:text-slate-200">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs font-normal text-black dark:text-slate-200">
                      {item.program.code || "-"}
                    </td>
                    <td className="px-4 py-3 text-left font-normal text-black dark:text-slate-100">
                      <div>{item.program.title}</div>
                      {item.program.vocationalName && (
                        <div className="text-[11.5px] text-black/60 dark:text-slate-400 mt-0.5">
                          Kejuruan: {item.program.vocationalName}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-block rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                        v{item.program.version}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-normal text-black dark:text-slate-200">
                      {item.program.totalModules} Modul &bull;{" "}
                      {item.program.totalDuration} JP
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled
                          title="Detail program pada batch akan dibuat terpisah"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-[12.5px] font-semibold text-slate-400 cursor-not-allowed dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500"
                        >
                          <IconEyeFill className="h-3.5 w-3.5" />
                          Detail
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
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
      </div>

      {/* Modal Tambah Program Pelatihan ke Batch */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-black dark:text-white">
                  Tambah Program ke Batch {paket.batch}
                </h3>
                <p className="text-xs text-black/65 dark:text-slate-400">
                  Pilih program pelatihan yang tersimpan di menu Program Pelatihan.
                </p>
              </div>
              <button
                type="button"
                disabled={checkingVersion}
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-[13.5px] font-semibold text-black dark:text-white">
                  Program Pelatihan (Data Lokal) <span className="text-rose-600">*</span>
                </label>
                <SearchableSelect
                  value={selectedProgramId}
                  onChange={setSelectedProgramId}
                  options={availableSelectOptions}
                  placeholder="Pilih program pelatihan..."
                  searchPlaceholder="Cari kode atau judul program..."
                  emptyText="Tidak ada program lokal tersedia atau sudah ditambahkan."
                  searchable
                  clearable
                  showResetOption={false}
                />
              </div>

              {checkingVersion && (
                <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
                  <IconRefreshFill className="h-4 w-4 animate-spin shrink-0" />
                  <span>Memeriksa pembaruan versi program...</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={checkingVersion}
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={checkingVersion || !selectedProgramId}
                onClick={() => void handleCheckAndAddProgram()}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <IconPlusFill className="h-4 w-4" />
                {checkingVersion ? "Memeriksa..." : "Tambahkan ke Batch"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Versi Baru Program */}
      {versionPrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-amber-50/70 px-6 py-4 dark:border-slate-800 dark:bg-amber-950/30">
              <h3 className="text-base font-bold text-black dark:text-white">
                Ditemukan Versi Program Terbaru
              </h3>
              <button
                type="button"
                disabled={submittingConfirm}
                onClick={() => setVersionPrompt(null)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-200/60 dark:text-slate-400"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-[13.5px] text-black dark:text-slate-200">
              <p>
                Program pelatihan yang Anda pilih memiliki versi lebih baru. Apakah
                Anda tetap ingin menggunakan versi lama atau beralih ke versi terbaru?
              </p>

              <div className="grid grid-cols-1 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-xs font-bold uppercase text-black/60 dark:text-slate-400">
                    Versi Dipilih (Lama)
                  </div>
                  <div className="mt-1 font-semibold">
                    {versionPrompt.currentProgram.title}
                  </div>
                  <div className="mt-1 text-xs">
                    Versi:{" "}
                    <span className="font-bold">
                      v{versionPrompt.currentProgram.version}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-300 bg-blue-50/60 p-3.5 dark:border-blue-800 dark:bg-blue-950/40">
                  <div className="text-xs font-bold uppercase text-blue-800 dark:text-blue-300">
                    Versi Terbaru Tersedia (
                    {versionPrompt.latestSource === "api"
                      ? "Server Proglat"
                      : "Data Lokal"}
                    )
                  </div>
                  <div className="mt-1 font-semibold text-black dark:text-white">
                    {versionPrompt.latestProgram.title}
                  </div>
                  <div className="mt-1 text-xs text-black/80 dark:text-slate-300">
                    Versi:{" "}
                    <span className="font-bold text-blue-700 dark:text-blue-300">
                      v{versionPrompt.latestProgram.version}
                    </span>{" "}
                    &bull; {versionPrompt.latestProgram.totalModules} Modul &bull;{" "}
                    {versionPrompt.latestProgram.totalDuration} JP
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={submittingConfirm}
                onClick={() => void handleConfirmVersionChoice("use_existing")}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Tetap Versi Lama (v{versionPrompt.currentProgram.version})
              </button>
              <button
                type="button"
                disabled={submittingConfirm}
                onClick={() => void handleConfirmVersionChoice("use_latest")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <IconCheckCircleFill className="h-4 w-4" />
                {submittingConfirm
                  ? "Memproses..."
                  : `Gunakan Versi Terbaru (v${versionPrompt.latestProgram.version})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Program dari Batch */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">
                Hapus Program dari Batch
              </h3>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-black/60 hover:bg-slate-100 dark:text-slate-400"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-2 text-[13.5px] text-black dark:text-slate-200">
              <p>
                Apakah Anda yakin ingin menghapus program{" "}
                <strong>{deleteTarget.program.title}</strong> (v
                {deleteTarget.program.version}) dari Batch {paket.batch}?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleRemoveProgram()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                <IconTrashFill className="h-4 w-4" />
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ubah Paket Pelatihan */}
      <PaketPelatihanModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onSuccess={() => router.refresh()}
        editingData={paket}
        jenisOptions={jenisOptions}
      />
    </div>
  );
}
