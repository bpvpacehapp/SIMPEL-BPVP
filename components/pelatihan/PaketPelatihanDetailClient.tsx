"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { useToast } from "@/components/providers/ToastProvider";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import type { HariLiburItem } from "@/lib/hari-libur";
import {
  calculateTrainingSchedule,
  formatDateOnlyId,
  toDateOnlyString,
} from "@/lib/training-schedule";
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
  tglMulaiPelatihan: string | null;
  customMasukDates: string[];
  customLiburDates: string[];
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
  initialHolidays: HariLiburItem[];
  initialHolidayError?: string | null;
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
  initialHolidays,
  initialHolidayError = null,
}: PaketPelatihanDetailClientProps) {
  const canEdit = userRole !== "USER";
  const router = useRouter();
  const { showToast } = useToast();

  const [linkedPrograms, setLinkedPrograms] =
    useState<LinkedPaketProgram[]>(initialPrograms);
  const [editModalOpen, setEditModalOpen] = useState(false);

  // Data Hari Libur SIMPEG
  const [holidays, setHolidays] = useState<HariLiburItem[]>(initialHolidays);
  const [holidayError, setHolidayError] = useState<string | null>(
    initialHolidayError
  );
  const [reloadingHolidays, setReloadingHolidays] = useState(false);

  // Modal Detail & Jadwal Mulai Per Program
  const [detailTarget, setDetailTarget] = useState<LinkedPaketProgram | null>(
    null
  );
  const [useDefaultStartDate, setUseDefaultStartDate] = useState(true);
  const [customStartDate, setCustomStartDate] = useState("");
  const [customMasukDates, setCustomMasukDates] = useState<string[]>([]);
  const [customLiburDates, setCustomLiburDates] = useState<string[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);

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

  const handleRefreshHolidays = async () => {
    setReloadingHolidays(true);
    try {
      const res = await fetch("/api/hari-libur", { cache: "no-store" });
      const json = await safeParseJson<{
        success?: boolean;
        data?: HariLiburItem[];
        message?: string;
      }>(res);
      if (!res.ok || !json?.success || !Array.isArray(json.data)) {
        throw new Error(
          json?.message || "Gagal memuat data hari libur dari SIMPEG."
        );
      }
      setHolidays(json.data);
      setHolidayError(null);
      showToast({
        type: "success",
        title: "Hari Libur Diperbarui",
        message: `Berhasil memuat ${json.data.length} data hari libur dari SIMPEG.`,
      });
    } catch (error) {
      const msg = toUserFriendlyMessage(
        error,
        "Gagal memuat data hari libur dari SIMPEG."
      );
      setHolidayError(msg);
      showToast({
        type: "error",
        title: "Gagal Memuat Hari Libur",
        message: msg,
      });
    } finally {
      setReloadingHolidays(false);
    }
  };

  const holidayMap = useMemo(() => {
    const map = new Map<string, HariLiburItem>();
    for (const h of holidays) {
      const key = toDateOnlyString(h.date);
      if (key && !map.has(key)) {
        map.set(key, h);
      }
    }
    return map;
  }, [holidays]);

  const openProgramDetail = (item: LinkedPaketProgram) => {
    setDetailTarget(item);
    if (item.tglMulaiPelatihan) {
      setUseDefaultStartDate(false);
      setCustomStartDate(toDateOnlyString(item.tglMulaiPelatihan) || "");
    } else {
      setUseDefaultStartDate(true);
      setCustomStartDate(toDateOnlyString(paket.tglMulaiPelatihan) || "");
    }
    setCustomMasukDates(item.customMasukDates ?? []);
    setCustomLiburDates(item.customLiburDates ?? []);
  };

  const toggleCalendarDate = (dateKey: string) => {
    if (!canEdit || paket.deletedAt) return;
    if (customMasukDates.includes(dateKey)) {
      setCustomMasukDates((prev) => prev.filter((d) => d !== dateKey));
      return;
    }
    if (customLiburDates.includes(dateKey)) {
      setCustomLiburDates((prev) => prev.filter((d) => d !== dateKey));
      return;
    }

    const [y, m, d] = dateKey.split("-").map(Number);
    const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const isWeekendOff = dayOfWeek === 0 || (!paket.sabtuMasuk && dayOfWeek === 6);
    const isHoliday = holidayMap.has(dateKey);

    if (isWeekendOff || isHoliday) {
      setCustomMasukDates((prev) => [...prev, dateKey].sort());
    } else {
      setCustomLiburDates((prev) => [...prev, dateKey].sort());
    }
  };

  const previewSchedule = useMemo(() => {
    if (!detailTarget) return null;
    const effectiveStart = useDefaultStartDate
      ? paket.tglMulaiPelatihan
      : customStartDate;
    return calculateTrainingSchedule({
      startDate: effectiveStart,
      totalJp: detailTarget.program.totalDuration,
      jpPerHari: paket.jamPelatihanPerHari,
      sabtuMasuk: paket.sabtuMasuk,
      holidays,
      customMasukDates,
      customLiburDates,
    });
  }, [
    detailTarget,
    useDefaultStartDate,
    customStartDate,
    paket.tglMulaiPelatihan,
    paket.jamPelatihanPerHari,
    paket.sabtuMasuk,
    holidays,
    customMasukDates,
    customLiburDates,
  ]);

  const effectiveDateSet = useMemo(
    () => new Set(previewSchedule?.effectiveDates ?? []),
    [previewSchedule]
  );

  const programMonths = useMemo(() => {
    const startStr =
      previewSchedule?.requestedStartDate ??
      toDateOnlyString(
        useDefaultStartDate ? paket.tglMulaiPelatihan : customStartDate
      );
    const endStr = previewSchedule?.endDate ?? startStr;
    if (!startStr || !endStr) return [];

    const [sy, sm] = startStr.split("-").map(Number);
    const [ey, em] = endStr.split("-").map(Number);
    if (!sy || !sm || !ey || !em) return [];

    const months: Array<{
      key: string;
      year: number;
      month: number;
      label: string;
      cells: Array<string | null>;
    }> = [];

    let curYear = sy;
    let curMonth = sm - 1; // 0-indexed
    const endTotalMonths = ey * 12 + (em - 1);

    for (let guard = 0; guard < 12; guard += 1) {
      if (curYear * 12 + curMonth > endTotalMonths) break;

      const firstDayOfWeek = new Date(
        Date.UTC(curYear, curMonth, 1)
      ).getUTCDay();
      const daysInMonth = new Date(
        Date.UTC(curYear, curMonth + 1, 0)
      ).getUTCDate();
      const cells: Array<string | null> = [];
      for (let i = 0; i < firstDayOfWeek; i += 1) {
        cells.push(null);
      }
      for (let d = 1; d <= daysInMonth; d += 1) {
        const mm = String(curMonth + 1).padStart(2, "0");
        const dd = String(d).padStart(2, "0");
        cells.push(`${curYear}-${mm}-${dd}`);
      }

      const label = new Date(
        Date.UTC(curYear, curMonth, 1)
      ).toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });

      months.push({
        key: `${curYear}-${String(curMonth + 1).padStart(2, "0")}`,
        year: curYear,
        month: curMonth,
        label,
        cells,
      });

      if (curMonth === 11) {
        curYear += 1;
        curMonth = 0;
      } else {
        curMonth += 1;
      }
    }

    return months;
  }, [
    previewSchedule,
    useDefaultStartDate,
    customStartDate,
    paket.tglMulaiPelatihan,
  ]);

  const handleSaveProgramSchedule = async () => {
    if (!detailTarget) return;
    if (!useDefaultStartDate && !customStartDate) {
      showToast({
        type: "error",
        title: "Tanggal Mulai Wajib Diisi",
        message: "Pilih tanggal mulai khusus atau gunakan tanggal default paket.",
      });
      return;
    }

    setSavingSchedule(true);
    try {
      const res = await fetch(
        `/api/pelatihan/paket-pelatihan/${paket.id}/programs/${detailTarget.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tglMulaiPelatihan: useDefaultStartDate ? null : customStartDate,
            customMasukDates,
            customLiburDates,
          }),
        }
      );
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(json?.message || "Gagal menyimpan jadwal program.");
      }

      showToast({
        type: "success",
        title: "Jadwal Program Diperbarui",
        message: json.message || "Tanggal mulai program berhasil disimpan.",
      });
      setDetailTarget(null);
      await reloadPrograms();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan Jadwal",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kendala saat menyimpan jadwal program."
        ),
      });
    } finally {
      setSavingSchedule(false);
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-black dark:text-white">
              Daftar Program Pelatihan ({linkedPrograms.length})
            </h2>
            <p className="text-xs text-black/60 dark:text-slate-400 mt-0.5">
              Program pelatihan lokal yang terdaftar pada Batch {paket.batch} Tahun{" "}
              {paket.tahun}. Tanggal selesai dihitung otomatis dari total JP &divide;{" "}
              {paket.jamPelatihanPerHari} JP/hari (tidak termasuk{" "}
              {paket.sabtuMasuk ? "Minggu" : "Sabtu & Minggu"} dan hari libur nasional/cuti bersama).
            </p>
          </div>
          <button
            type="button"
            disabled={reloadingHolidays}
            onClick={() => void handleRefreshHolidays()}
            title="Sinkronkan ulang kalender hari libur dari SIMPEG"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            <IconRefreshFill
              className={`h-3.5 w-3.5 ${reloadingHolidays ? "animate-spin" : ""}`}
            />
            {reloadingHolidays
              ? "Menyinkronkan..."
              : `Kalender Libur (${holidays.length})`}
          </button>
        </div>

        {holidayError && (
          <div className="mx-4 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Data hari libur SIMPEG belum termuat ({holidayError}). Estimasi tanggal
            selesai sementara hanya memperhitungkan akhir pekan.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
              <tr>
                <th className="w-14 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  No
                </th>
                <th className="w-32 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Kode Program
                </th>
                <th className="border-b border-slate-200 px-4 py-3.5 text-center dark:border-slate-700">
                  Judul Program
                </th>
                <th className="w-20 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Versi
                </th>
                <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Modul & Durasi
                </th>
                <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Tanggal Mulai
                </th>
                <th className="w-40 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Tanggal Selesai
                </th>
                <th className="w-44 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {linkedPrograms.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada program pelatihan yang ditambahkan ke batch ini.
                  </td>
                </tr>
              ) : (
                linkedPrograms.map((item, idx) => {
                  const effectiveStart =
                    item.tglMulaiPelatihan ?? paket.tglMulaiPelatihan;
                  const schedule = calculateTrainingSchedule({
                    startDate: effectiveStart,
                    totalJp: item.program.totalDuration,
                    jpPerHari: paket.jamPelatihanPerHari,
                    sabtuMasuk: paket.sabtuMasuk,
                    holidays,
                    customMasukDates: item.customMasukDates,
                    customLiburDates: item.customLiburDates,
                  });

                  return (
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
                        <div className="font-medium text-black dark:text-slate-100">
                          {formatDateOnlyId(effectiveStart)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {schedule ? (
                          <div>
                            <div className="font-semibold text-blue-800 dark:text-blue-400">
                              {formatDateOnlyId(schedule.endDate)}
                            </div>
                            <div className="text-[11px] text-black/60 dark:text-slate-400 mt-0.5">
                              {schedule.trainingDays} hari efektif
                              {schedule.skippedHolidays.length > 0
                                ? ` • +${schedule.skippedHolidays.length} libur`
                                : ""}
                            </div>
                          </div>
                        ) : (
                          <span className="text-black/50 dark:text-slate-500">
                            -
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openProgramDetail(item)}
                            title="Lihat & atur tanggal mulai program"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-800 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-blue-800 transition-colors hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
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
                  );
                })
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

            <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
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
            <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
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

      {/* Modal Detail & Pengaturan Tanggal Mulai Program */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 sm:p-6 backdrop-blur-[2px]">
          <div className="flex flex-col w-full max-w-[1540px] max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-black dark:text-white">
                  Detail & Jadwal Pelatihan Program
                </h3>
                <p className="text-sm text-black/65 dark:text-slate-400 mt-0.5">
                  {detailTarget.program.code ? `[${detailTarget.program.code}] ` : ""}
                  {detailTarget.program.title} (v{detailTarget.program.version})
                </p>
              </div>
              <button
                type="button"
                disabled={savingSchedule}
                onClick={() => setDetailTarget(null)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto visible-scrollbar p-4 sm:p-5 space-y-4">
              {/* Info Durasi Program & Paket */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-black/65 dark:text-slate-400">
                    Total Durasi
                  </div>
                  <div className="mt-0.5 text-base font-bold text-black dark:text-white">
                    {detailTarget.program.totalDuration} JP
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-black/65 dark:text-slate-400">
                    JP / Hari (Paket)
                  </div>
                  <div className="mt-0.5 text-base font-bold text-black dark:text-white">
                    {paket.jamPelatihanPerHari} JP
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-black/65 dark:text-slate-400">
                    Hari Efektif
                  </div>
                  <div className="mt-0.5 text-base font-bold text-black dark:text-white">
                    {previewSchedule ? `${previewSchedule.trainingDays} hari` : "-"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="font-semibold text-black/65 dark:text-slate-400">
                    Sabtu Masuk
                  </div>
                  <div className="mt-0.5 text-base font-bold text-black dark:text-white">
                    {paket.sabtuMasuk ? "Masuk" : "Libur"}
                  </div>
                </div>
              </div>

              {/* 2-Kolom: Kiri (Tanggal Mulai + Hasil) | Kanan (Semua Bulan Kalender Program) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* KOLOM KIRI */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Pengaturan Tanggal Mulai */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-slate-800">
                    <div className="text-sm font-bold text-black dark:text-white">
                      Tanggal Mulai Program
                    </div>

                    <label className="flex items-start gap-2.5 text-sm text-black dark:text-slate-200 cursor-pointer">
                      <input
                        type="radio"
                        name="startDateMode"
                        disabled={!canEdit || Boolean(paket.deletedAt)}
                        checked={useDefaultStartDate}
                        onChange={() => setUseDefaultStartDate(true)}
                        className="mt-1 h-4 w-4 accent-blue-800 cursor-pointer"
                      />
                      <span>
                        Gunakan Tanggal Default Paket{" "}
                        <strong className="text-blue-800 dark:text-blue-400">
                          ({formatDateOnlyId(paket.tglMulaiPelatihan)})
                        </strong>
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 text-sm text-black dark:text-slate-200 cursor-pointer">
                      <input
                        type="radio"
                        name="startDateMode"
                        disabled={!canEdit || Boolean(paket.deletedAt)}
                        checked={!useDefaultStartDate}
                        onChange={() => {
                          setUseDefaultStartDate(false);
                          const fallback =
                            customStartDate ||
                            toDateOnlyString(paket.tglMulaiPelatihan) ||
                            "";
                          if (!customStartDate && fallback) {
                            setCustomStartDate(fallback);
                          }
                        }}
                        className="mt-1 h-4 w-4 accent-blue-800 cursor-pointer"
                      />
                      <span className="flex-1">
                        Atur Tanggal Mulai Khusus untuk Program Ini
                      </span>
                    </label>

                    {!useDefaultStartDate && (
                      <div className="pl-6">
                        <input
                          type="date"
                          disabled={!canEdit || Boolean(paket.deletedAt)}
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-black focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Hasil Kalkulasi Selesai & Tabel Hari Libur */}
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3.5 dark:border-blue-900/60 dark:bg-blue-950/25">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                          Estimasi Tanggal Penyelesaian
                        </div>
                        <div className="mt-1 text-2xl font-bold text-blue-900 dark:text-blue-200">
                          {previewSchedule
                            ? formatDateOnlyId(previewSchedule.endDate)
                            : "-"}
                        </div>
                        {previewSchedule &&
                          previewSchedule.firstEffectiveDate !==
                            previewSchedule.requestedStartDate && (
                            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                              Mulai efektif pada{" "}
                              <strong>
                                {formatDateOnlyId(
                                  previewSchedule.firstEffectiveDate
                                )}
                              </strong>{" "}
                              karena tanggal awal libur.
                            </p>
                          )}
                      </div>
                      {previewSchedule && (
                        <div className="text-right text-xs text-black/75 dark:text-slate-300 space-y-0.5">
                          <div>
                            Rentang kalender:{" "}
                            <strong>{previewSchedule.calendarDays} hari</strong>
                          </div>
                          <div>
                            Akhir pekan dilewati:{" "}
                            <strong>
                              {previewSchedule.skippedWeekendDays} hari
                            </strong>
                          </div>
                          <div>
                            Libur nasional dilewati:{" "}
                            <strong>
                              {previewSchedule.skippedHolidays.length} hari
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>

                    {previewSchedule &&
                    previewSchedule.skippedHolidays.length > 0 ? (
                      <div className="border-t border-blue-200/80 pt-3 dark:border-blue-900/50 space-y-2">
                        <div className="text-xs font-bold text-black dark:text-slate-200">
                          Hari Libur Nasional / Cuti Bersama yang Dilewati
                        </div>
                        <div className="overflow-hidden rounded-lg border border-blue-200/80 bg-white dark:border-blue-900/50 dark:bg-slate-900">
                          <div className="max-h-40 overflow-y-auto visible-scrollbar">
                            <table className="w-full border-collapse text-xs">
                              <thead className="sticky top-0 bg-slate-100 font-bold text-black dark:bg-slate-800 dark:text-white">
                                <tr>
                                  <th className="w-9 border-b border-slate-200 px-2 py-2 text-center dark:border-slate-700">
                                    No
                                  </th>
                                  <th className="w-28 border-b border-slate-200 px-2.5 py-2 text-left dark:border-slate-700">
                                    Tanggal
                                  </th>
                                  <th className="border-b border-slate-200 px-2.5 py-2 text-left dark:border-slate-700">
                                    Keterangan
                                  </th>
                                  <th className="w-28 border-b border-slate-200 px-2 py-2 text-center dark:border-slate-700">
                                    Jenis
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                {previewSchedule.skippedHolidays.map((h, i) => (
                                  <tr
                                    key={h.date}
                                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/40"
                                  >
                                    <td className="px-2 py-1.5 text-center text-black dark:text-slate-200">
                                      {i + 1}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-medium text-black dark:text-slate-100 whitespace-nowrap">
                                      {formatDateOnlyId(h.date)}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-black dark:text-slate-200">
                                      {h.name}
                                    </td>
                                    <td className="px-2 py-1.5 text-center">
                                      <span
                                        className={`inline-block rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${
                                          h.isJointHoliday
                                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                            : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                        }`}
                                      >
                                        {h.isJointHoliday
                                          ? "Cuti Bersama"
                                          : "Libur Nasional"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="border-t border-blue-200/80 pt-2.5 text-xs text-black/65 dark:border-blue-900/50 dark:text-slate-400">
                        Tidak ada hari libur nasional/cuti bersama pada rentang pelatihan ini.
                      </p>
                    )}
                  </div>
                </div>

                {/* KOLOM KANAN: SEMUA BULAN KALENDER PROGRAM DALAM SATU FRAME */}
                <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-black dark:text-white">
                        Kalender Penyesuaian Hari ({programMonths.length} Bulan)
                      </div>
                      <p className="text-xs text-black/60 dark:text-slate-400">
                        Menampilkan seluruh bulan selama masa program. Klik tanggal untuk meliburkan hari kerja atau membuat tanggal merah masuk.
                      </p>
                    </div>
                  </div>

                  {/* Grid Multi-Bulan */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {programMonths.map((monthObj) => (
                      <div
                        key={monthObj.key}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/50"
                      >
                        <div className="rounded-md bg-slate-100 py-1 text-center text-xs font-bold capitalize text-black dark:bg-slate-800 dark:text-white">
                          {monthObj.label}
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold text-black/65 dark:text-slate-400">
                          <div className="text-rose-600 dark:text-rose-400">
                            Min
                          </div>
                          <div>Sen</div>
                          <div>Sel</div>
                          <div>Rab</div>
                          <div>Kam</div>
                          <div>Jum</div>
                          <div
                            className={
                              !paket.sabtuMasuk
                                ? "text-rose-600 dark:text-rose-400"
                                : ""
                            }
                          >
                            Sab
                          </div>
                        </div>

                        <div className="grid grid-cols-7 gap-1">
                          {monthObj.cells.map((dateKey, idx) => {
                            if (!dateKey) {
                              return (
                                <div
                                  key={`${monthObj.key}-empty-${idx}`}
                                  className="h-7"
                                />
                              );
                            }

                            const dayNum = Number(dateKey.slice(8, 10));
                            const [y, m, d] = dateKey.split("-").map(Number);
                            const dow = new Date(
                              Date.UTC(y, m - 1, d)
                            ).getUTCDay();
                            const isWeekendOff =
                              dow === 0 || (!paket.sabtuMasuk && dow === 6);
                            const holiday = holidayMap.get(dateKey);
                            const isCustomMasuk =
                              customMasukDates.includes(dateKey);
                            const isCustomLibur =
                              customLiburDates.includes(dateKey);
                            const isEffective = effectiveDateSet.has(dateKey);

                            let cellClass =
                              "border border-slate-200 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
                            let statusLabel =
                              "Hari kerja normal — Klik untuk liburkan";

                            if (isCustomMasuk) {
                              cellClass =
                                "border border-blue-800 bg-blue-700 text-white ring-2 ring-blue-300 hover:bg-blue-800 dark:border-blue-500 dark:bg-blue-600 dark:ring-blue-500/50";
                              statusLabel =
                                "Masuk Khusus (Override) — Klik untuk kembalikan ke default";
                            } else if (isCustomLibur) {
                              cellClass =
                                "border border-amber-400 bg-amber-100 text-amber-900 line-through hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200";
                              statusLabel =
                                "Diliburkan Manual (Override) — Klik untuk kembalikan ke default";
                            } else if (isEffective) {
                              cellClass =
                                "border border-blue-300 bg-blue-100 text-blue-900 font-bold hover:bg-blue-200 dark:border-blue-700 dark:bg-blue-900/50 dark:text-blue-200";
                              statusLabel =
                                "Hari pelatihan efektif — Klik untuk liburkan";
                            } else if (holiday) {
                              cellClass =
                                "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300";
                              statusLabel = `${holiday.name} — Klik untuk jadikan masuk`;
                            } else if (isWeekendOff) {
                              cellClass =
                                "border border-slate-200 bg-slate-100 text-slate-400 hover:bg-slate-200 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500";
                              statusLabel =
                                "Akhir pekan (Libur) — Klik untuk jadikan masuk";
                            }

                            return (
                              <button
                                key={dateKey}
                                type="button"
                                disabled={!canEdit || Boolean(paket.deletedAt)}
                                onClick={() => toggleCalendarDate(dateKey)}
                                title={`${formatDateOnlyId(dateKey)}: ${statusLabel}`}
                                className={`relative flex h-7 items-center justify-center rounded-md text-[12px] font-semibold transition-colors ${
                                  canEdit && !paket.deletedAt
                                    ? "cursor-pointer"
                                    : "cursor-default"
                                } ${cellClass}`}
                              >
                                {dayNum}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Legend */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 pt-2.5 text-[11.5px] text-black/75 dark:border-slate-800 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-blue-300 bg-blue-100 dark:border-blue-700 dark:bg-blue-900/50" />
                      <span>Hari Pelatihan Efektif</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-rose-200 bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/40" />
                      <span>Libur / Akhir Pekan</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-blue-700 dark:bg-blue-600" />
                      <span>Masuk Manual</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-amber-400 bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60" />
                      <span>Libur Manual</span>
                    </div>
                  </div>

                  {/* Ringkasan Override */}
                  {(customMasukDates.length > 0 ||
                    customLiburDates.length > 0) && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-black dark:text-slate-200">
                          Penyesuaian Aktif (
                          {customMasukDates.length + customLiburDates.length})
                        </span>
                        {canEdit && !paket.deletedAt && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomMasukDates([]);
                              setCustomLiburDates([]);
                            }}
                            className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-400 cursor-pointer"
                          >
                            Reset Semua
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {customMasukDates.map((d) => (
                          <button
                            key={`in-${d}`}
                            type="button"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            onClick={() => toggleCalendarDate(d)}
                            title="Klik untuk hapus penyesuaian"
                            className="rounded-md bg-blue-100 px-2 py-0.5 font-semibold text-blue-800 hover:bg-blue-200 dark:bg-blue-900/50 dark:text-blue-200 cursor-pointer"
                          >
                            Masuk: {formatDateOnlyId(d)} &times;
                          </button>
                        ))}
                        {customLiburDates.map((d) => (
                          <button
                            key={`out-${d}`}
                            type="button"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            onClick={() => toggleCalendarDate(d)}
                            title="Klik untuk hapus penyesuaian"
                            className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                          >
                            Libur: {formatDateOnlyId(d)} &times;
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={savingSchedule}
                onClick={() => setDetailTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {canEdit && !paket.deletedAt ? "Batal" : "Tutup"}
              </button>
              {canEdit && !paket.deletedAt && (
                <button
                  type="button"
                  disabled={savingSchedule}
                  onClick={() => void handleSaveProgramSchedule()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  <IconCheckCircleFill className="h-4 w-4" />
                  {savingSchedule ? "Menyimpan..." : "Simpan Jadwal"}
                </button>
              )}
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
