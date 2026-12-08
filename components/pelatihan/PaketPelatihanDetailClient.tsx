"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { useToast } from "@/components/providers/ToastProvider";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import type { HariLiburItem } from "@/lib/hari-libur";
import {
  calculateTrainingSchedule,
  formatDateOnlyId,
  getProgramMetode,
  toDateOnlyString,
  toRoman,
} from "@/lib/training-schedule";
import {
  IconArrowLeftFill,
  IconCheckCircleFill,
  IconCloseFill,
  IconDownloadFill,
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
import { PaketMatrixPreviewModal } from "./PaketMatrixPreviewModal";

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

export interface ProgramInstrukturRecord {
  id: string;
  source: "SIMPEG" | "OUTSOURCING";
  peran: "UTAMA" | "PENGGANTI";
  userId: string | null;
  outsourcingId: string | null;
  user?: {
    id: string;
    nama: string;
    nip: string | null;
    jabatan: string | null;
    unitKerja: string | null;
  } | null;
  outsourcing?: {
    id: string;
    namaLengkap: string;
    nik: string;
    asalInstansi: string;
  } | null;
}

export interface LinkedPaketProgram {
  id: string;
  paketPelatihanId: string;
  programId: string;
  kelas: number;
  lokasiPelatihanId: string | null;
  lokasiPelatihan: { id: string; namaLokasi: string } | null;
  sisnakerTrainingId?: string | null;
  tglMulaiPelatihan: string | null;
  sabtuMasuk: boolean | null;
  customMasukDates: string[];
  customLiburDates: string[];
  customOnlineDates: string[];
  customOfflineDates: string[];
  createdAt: string;
  program: LocalProglatOption & {
    vocationalName: string | null;
  };
  instrukturs?: ProgramInstrukturRecord[];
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

interface ProgramInstrukturDraft {
  key: string;
  source: "SIMPEG" | "OUTSOURCING";
  refId: string;
  peran: "UTAMA" | "PENGGANTI";
  nama: string;
  subtitle: string;
}

interface PaketPelatihanDetailClientProps {
  userRole: Role;
  paket: PaketPelatihanRecord;
  initialPrograms: LinkedPaketProgram[];
  localProglatOptions: LocalProglatOption[];
  jenisOptions: SelectOption[];
  simpegUserOptions: SelectOption[];
  outsourcingOptions: SelectOption[];
  lokasiOptions: SelectOption[];
  initialHolidays: HariLiburItem[];
  initialHolidayError?: string | null;
}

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

export function PaketPelatihanDetailClient({
  userRole,
  paket,
  initialPrograms,
  localProglatOptions,
  jenisOptions,
  simpegUserOptions,
  outsourcingOptions,
  lokasiOptions,
  initialHolidays,
  initialHolidayError = null,
}: PaketPelatihanDetailClientProps) {
  const canEdit = userRole !== "USER";
  const router = useRouter();
  const { showToast } = useToast();

  const [linkedPrograms, setLinkedPrograms] =
    useState<LinkedPaketProgram[]>(initialPrograms);
  const { sort, toggleSort, sortedItems: sortedLinkedPrograms } = useTableSort(
    linkedPrograms,
    {
      judul: (lp) => `${lp.program.title} ${lp.kelas ?? 1}`,
      lokasi: (lp) => lp.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh",
      versi: (lp) => lp.program.version,
      durasi: (lp) => lp.program.totalDuration,
      mulai: (lp) => lp.tglMulaiPelatihan ?? paket.tglMulaiPelatihan,
      sabtu: (lp) => Boolean(lp.sabtuMasuk ?? paket.sabtuMasuk),
    }
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [matrixPreviewOpen, setMatrixPreviewOpen] = useState(false);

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
  const [programSabtuMasuk, setProgramSabtuMasuk] = useState<boolean | null>(
    null
  );
  const [programLokasiId, setProgramLokasiId] = useState("");
  const [programSisnakerId, setProgramSisnakerId] = useState("");
  const [customMasukDates, setCustomMasukDates] = useState<string[]>([]);
  const [customLiburDates, setCustomLiburDates] = useState<string[]>([]);
  const [customOnlineDates, setCustomOnlineDates] = useState<string[]>([]);
  const [customOfflineDates, setCustomOfflineDates] = useState<string[]>([]);
  const [calendarClickMode, setCalendarClickMode] = useState<
    "HOLIDAY" | "ONLINE" | "OFFLINE"
  >("HOLIDAY");
  const [programInstrukturs, setProgramInstrukturs] = useState<
    ProgramInstrukturDraft[]
  >([]);
  const [addInstModalOpen, setAddInstModalOpen] = useState(false);
  const [selectedInstId, setSelectedInstId] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Modal Tambah Program ke Batch
  const [addOpen, setAddOpen] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [selectedLokasiId, setSelectedLokasiId] = useState("");
  const [checkingVersion, setCheckingVersion] = useState(false);

  const lokasiSelectOptions = useMemo<SelectOption[]>(
    () => [
      { value: "", label: "BPVP Banda Aceh (Default)" },
      ...lokasiOptions,
    ],
    [lokasiOptions]
  );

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

  const availableSelectOptions = useMemo<SelectOption[]>(() => {
    return localProglatOptions.map((p) => ({
      value: p.id,
      label: `${p.code ? `[${p.code}] ` : ""}${p.title} (v${p.version})`,
    }));
  }, [localProglatOptions]);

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
    setProgramSabtuMasuk(
      typeof item.sabtuMasuk === "boolean" ? item.sabtuMasuk : null
    );
    setProgramLokasiId(item.lokasiPelatihanId || "");
    setProgramSisnakerId(item.sisnakerTrainingId || "");
    setCustomMasukDates(item.customMasukDates ?? []);
    setCustomLiburDates(item.customLiburDates ?? []);
    setCustomOnlineDates(item.customOnlineDates ?? []);
    setCustomOfflineDates(item.customOfflineDates ?? []);
    setCalendarClickMode("HOLIDAY");
    const mappedInst: ProgramInstrukturDraft[] = (item.instrukturs ?? []).map(
      (inst) => {
        if (inst.source === "OUTSOURCING") {
          const refId = inst.outsourcingId || inst.outsourcing?.id || "";
          return {
            key: `OUTSOURCING:${refId}`,
            source: "OUTSOURCING",
            refId,
            peran: inst.peran,
            nama: inst.outsourcing?.namaLengkap || "Instruktur Outsourcing",
            subtitle: inst.outsourcing?.asalInstansi || inst.outsourcing?.nik || "Outsourcing",
          };
        }
        const refId = inst.userId || inst.user?.id || "";
        return {
          key: `SIMPEG:${refId}`,
          source: "SIMPEG",
          refId,
          peran: inst.peran,
          nama: inst.user?.nama || "Pegawai SIMPEG",
          subtitle:
            [inst.user?.nip, inst.user?.jabatan].filter(Boolean).join(" • ") ||
            "SIMPEG",
        };
      }
    );
    setProgramInstrukturs(mappedInst);
    setAddInstModalOpen(false);
    setSelectedInstId("");
  };

  const availableInstrukturOptions = useMemo<SelectOption[]>(() => {
    const usedKeys = new Set(programInstrukturs.map((i) => i.key));
    const simpegList = simpegUserOptions
      .filter((opt) => !usedKeys.has(`SIMPEG:${opt.value}`))
      .map((opt) => ({
        value: `SIMPEG:${opt.value}`,
        label: `[SIMPEG] ${opt.label}`,
      }));
    const outList = outsourcingOptions
      .filter((opt) => !usedKeys.has(`OUTSOURCING:${opt.value}`))
      .map((opt) => ({
        value: `OUTSOURCING:${opt.value}`,
        label: `[Outsourcing] ${opt.label}`,
      }));
    return [...simpegList, ...outList];
  }, [programInstrukturs, simpegUserOptions, outsourcingOptions]);

  const handleAddInstruktur = () => {
    if (!selectedInstId) return;
    const colonIdx = selectedInstId.indexOf(":");
    if (colonIdx === -1) return;

    const source = selectedInstId.slice(0, colonIdx) as
      | "SIMPEG"
      | "OUTSOURCING";
    const refId = selectedInstId.slice(colonIdx + 1);
    const key = `${source}:${refId}`;
    if (programInstrukturs.some((i) => i.key === key)) return;

    const sourceList =
      source === "SIMPEG" ? simpegUserOptions : outsourcingOptions;
    const found = sourceList.find((o) => o.value === refId);
    if (!found) return;

    const parts = found.label.split(" — ");
    const nama =
      source === "OUTSOURCING"
        ? parts[0]
        : found.label.split(" (")[0].split(" - ")[0];
    const subtitle =
      source === "OUTSOURCING"
        ? parts[1] || "Outsourcing"
        : found.label.slice(nama.length).trim() || "SIMPEG";

    setProgramInstrukturs((prev) => [
      ...prev,
      {
        key,
        source,
        refId,
        peran: prev.length === 0 ? "UTAMA" : "PENGGANTI",
        nama,
        subtitle,
      },
    ]);
    setSelectedInstId("");
    setAddInstModalOpen(false);
  };

  const handleSetUtama = (targetKey: string) => {
    if (!canEdit || paket.deletedAt) return;
    setProgramInstrukturs((prev) =>
      prev.map((item) => ({
        ...item,
        peran: item.key === targetKey ? "UTAMA" : "PENGGANTI",
      }))
    );
  };

  const handleRemoveInstruktur = (targetKey: string) => {
    if (!canEdit || paket.deletedAt) return;
    setProgramInstrukturs((prev) => {
      const next = prev.filter((item) => item.key !== targetKey);
      if (next.length > 0 && !next.some((i) => i.peran === "UTAMA")) {
        next[0] = { ...next[0], peran: "UTAMA" };
      }
      return next;
    });
  };

  const effectiveSabtuMasuk = programSabtuMasuk ?? paket.sabtuMasuk;

  const toggleCalendarDate = (dateKey: string) => {
    if (!canEdit || paket.deletedAt) return;

    if (calendarClickMode === "ONLINE") {
      if (!effectiveDateSet.has(dateKey)) return;
      setCustomOnlineDates((prev) =>
        prev.includes(dateKey)
          ? prev.filter((d) => d !== dateKey)
          : [...prev, dateKey].sort()
      );
      setCustomOfflineDates((prev) => prev.filter((d) => d !== dateKey));
      return;
    }

    if (calendarClickMode === "OFFLINE") {
      if (!effectiveDateSet.has(dateKey)) return;
      setCustomOfflineDates((prev) =>
        prev.includes(dateKey)
          ? prev.filter((d) => d !== dateKey)
          : [...prev, dateKey].sort()
      );
      setCustomOnlineDates((prev) => prev.filter((d) => d !== dateKey));
      return;
    }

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
    const isWeekendOff =
      dayOfWeek === 0 || (!effectiveSabtuMasuk && dayOfWeek === 6);
    const isHoliday = holidayMap.has(dateKey);

    if (isWeekendOff || isHoliday) {
      setCustomMasukDates((prev) => [...prev, dateKey].sort());
    } else {
      setCustomLiburDates((prev) => [...prev, dateKey].sort());
      setCustomOnlineDates((prev) => prev.filter((item) => item !== dateKey));
      setCustomOfflineDates((prev) => prev.filter((item) => item !== dateKey));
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
      sabtuMasuk: effectiveSabtuMasuk,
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
    effectiveSabtuMasuk,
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
            sabtuMasuk: programSabtuMasuk,
            lokasiPelatihanId: programLokasiId || null,
            sisnakerTrainingId: programSisnakerId.trim() || null,
            customMasukDates,
            customLiburDates,
            customOnlineDates,
            customOfflineDates,
            instrukturs: programInstrukturs.map(({ source, refId, peran }) => ({
              source,
              refId,
              peran,
            })),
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
            lokasiPelatihanId: selectedLokasiId || null,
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
      setSelectedLokasiId("");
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
            lokasiPelatihanId: selectedLokasiId || null,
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
      setSelectedLokasiId("");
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
              Batch {toRoman(paket.batch)}
            </span>{" "}
            &bull; Tahun {paket.tahun}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={linkedPrograms.length === 0}
            onClick={() => setMatrixPreviewOpen(true)}
            title="Preview & Download Matrix Jadwal Pelatihan (A4 PDF)"
            className="inline-flex items-center gap-2 rounded-lg border border-blue-800 bg-white px-4 py-2 text-[13.5px] font-semibold text-blue-800 shadow-sm transition-colors hover:bg-blue-50 disabled:opacity-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
          >
            <IconDownloadFill className="h-4 w-4" />
            Download Data
          </button>
          {canEdit && !paket.deletedAt && (
            <button
              type="button"
              onClick={() => {
                setSelectedProgramId("");
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              <IconPlusFill className="h-4 w-4" />
              Tambah Program Pelatihan
            </button>
          )}
        </div>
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

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
              Kebutuhan Assesment
            </div>
            <div className="mt-1.5 font-medium text-black dark:text-white">
              {paket.membutuhkanAssesment
                ? `Ya (${paket.assesmentWajib ? "Diwajibkan" : "Tidak Diwajibkan"})`
                : "Tidak"}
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
              Program pelatihan lokal yang terdaftar pada Batch{" "}
              {toRoman(paket.batch)} Tahun {paket.tahun}. Tanggal selesai dihitung
              otomatis dari total JP &divide;{" "}
              {paket.jamPelatihanPerHari} JP/hari (tidak termasuk{" "}
              {paket.sabtuMasuk ? "Minggu" : "Sabtu & Minggu"} dan hari libur nasional/cuti bersama).
            </p>
          </div>
          <button
            type="button"
            disabled={reloadingHolidays}
            onClick={() => void handleRefreshHolidays()}
            title="Sinkronkan ulang kalender hari libur dari SIMPEG"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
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
                <SortableTh
                  label="Judul Program"
                  sortKey="judul"
                  sort={sort}
                  onSort={toggleSort}
                  className="px-4 py-3.5"
                />
                <SortableTh
                  label="Lokasi"
                  sortKey="lokasi"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-40 px-3 py-3.5"
                />
                <SortableTh
                  label="Versi"
                  sortKey="versi"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-20 px-3 py-3.5"
                />
                <SortableTh
                  label="Modul & Durasi"
                  sortKey="durasi"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-36 px-3 py-3.5"
                />
                <SortableTh
                  label="Tanggal Mulai"
                  sortKey="mulai"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-36 px-3 py-3.5"
                />
                <th className="w-40 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Tanggal Selesai
                </th>
                <SortableTh
                  label="Sabtu Masuk"
                  sortKey="sabtu"
                  sort={sort}
                  onSort={toggleSort}
                  className="w-28 px-3 py-3.5"
                />
                <th className="w-44 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {linkedPrograms.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                  >
                    Belum ada program pelatihan yang ditambahkan ke batch ini.
                  </td>
                </tr>
              ) : (
                sortedLinkedPrograms.map((item, idx) => {
                  const effectiveStart =
                    item.tglMulaiPelatihan ?? paket.tglMulaiPelatihan;
                  const schedule = calculateTrainingSchedule({
                    startDate: effectiveStart,
                    totalJp: item.program.totalDuration,
                    jpPerHari: paket.jamPelatihanPerHari,
                    sabtuMasuk: item.sabtuMasuk ?? paket.sabtuMasuk,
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
                      <td className="px-4 py-3 text-left font-normal text-black dark:text-slate-100">
                        <div className="font-medium">
                          {item.program.title} {toRoman(item.kelas ?? 1)}
                        </div>
                        {item.program.vocationalName && (
                          <div className="text-[11.5px] text-black/60 dark:text-slate-400 mt-0.5">
                            Kejuruan: {item.program.vocationalName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-normal text-black dark:text-slate-200">
                        {item.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh"}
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
                        {(item.sabtuMasuk ?? paket.sabtuMasuk) ? (
                          <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300">
                            Masuk
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Libur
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
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-black dark:text-white">
                  Tambah Program ke Batch {toRoman(paket.batch)}
                </h3>
                <p className="text-xs text-black/65 dark:text-slate-400">
                  Pilih program pelatihan yang tersimpan di menu Program Pelatihan.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                disabled={checkingVersion}
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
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

              <div>
                <label className="mb-1.5 block text-[13.5px] font-semibold text-black dark:text-white">
                  Lokasi Pelatihan
                </label>
                <SearchableSelect
                  value={selectedLokasiId}
                  onChange={setSelectedLokasiId}
                  options={lokasiSelectOptions}
                  placeholder="BPVP Banda Aceh (Default)"
                  searchPlaceholder="Cari lokasi pelatihan..."
                  emptyText="Tidak ada lokasi terdaftar."
                  searchable
                  clearable={false}
                  showResetOption={false}
                />
                <p className="mt-1 text-[11px] text-black/60 dark:text-slate-400">
                  Default menggunakan BPVP Banda Aceh jika tidak dipilih lokasi lain.
                </p>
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
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={checkingVersion || !selectedProgramId}
                onClick={() => void handleCheckAndAddProgram()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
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
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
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
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Tetap Versi Lama (v{versionPrompt.currentProgram.version})
              </button>
              <button
                type="button"
                disabled={submittingConfirm}
                onClick={() => void handleConfirmVersionChoice("use_latest")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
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
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">
                Hapus Program dari Batch
              </h3>
              <button
                type="button"
                aria-label="Tutup modal"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-black/60 hover:bg-slate-100 dark:text-slate-400 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-2 text-[13.5px] text-black dark:text-slate-200">
              <p>
                Apakah Anda yakin ingin menghapus program{" "}
                <strong>
                  {deleteTarget.program.title} {toRoman(deleteTarget.kelas ?? 1)}
                </strong>{" "}
                (v{deleteTarget.program.version}) dari Batch{" "}
                {toRoman(paket.batch)}?
              </p>
            </div>
            <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleRemoveProgram()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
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
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-[2px]"
        >
          <div className="flex flex-col w-[98vw] max-w-[1720px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold text-black dark:text-white">
                  Detail & Jadwal Pelatihan Program
                </h3>
                <p className="text-sm text-black/65 dark:text-slate-400 mt-0.5">
                  {detailTarget.program.code ? `[${detailTarget.program.code}] ` : ""}
                  {detailTarget.program.title}{" "}
                  {toRoman(detailTarget.kelas ?? 1)} (v
                  {detailTarget.program.version})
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
              {/* Info Durasi Program, Paket & Estimasi Selesai */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-[13px]">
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
                    {effectiveSabtuMasuk ? "Masuk" : "Libur"}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <div className="font-semibold text-blue-800 dark:text-blue-300">
                    Estimasi Selesai
                  </div>
                  <div className="mt-0.5 text-base font-bold text-blue-900 dark:text-blue-200">
                    {previewSchedule
                      ? formatDateOnlyId(previewSchedule.endDate)
                      : "-"}
                  </div>
                  {previewSchedule && (
                    <div className="mt-0.5 text-[11px] text-blue-800/75 dark:text-blue-300/80">
                      {previewSchedule.calendarDays} hari kalender
                      {previewSchedule.skippedHolidays.length > 0
                        ? ` • ${previewSchedule.skippedHolidays.length} libur`
                        : ""}
                    </div>
                  )}
                </div>
              </div>

              {/* 2-Kolom: Kiri (Tanggal Mulai + Instruktur) | Kanan (Semua Bulan Kalender Program) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* KOLOM KIRI */}
                <div className="lg:col-span-5 space-y-4">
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

                    {/* Ketentuan Hari Sabtu Per Program */}
                    <div className="border-t border-slate-200 pt-3 space-y-2 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-black dark:text-white">
                          Ketentuan Hari Sabtu
                        </span>
                        <span className="text-[11px] text-black/60 dark:text-slate-400">
                          Default Paket: {paket.sabtuMasuk ? "Masuk" : "Libur"}
                        </span>
                      </div>
                      <div className="flex items-center gap-5 pt-0.5">
                        <label className="inline-flex items-center gap-2 text-sm text-black dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            checked={effectiveSabtuMasuk === true}
                            onChange={() =>
                              setProgramSabtuMasuk(
                                paket.sabtuMasuk === true ? null : true
                              )
                            }
                            className="h-4 w-4 rounded accent-blue-800 cursor-pointer"
                          />
                          <span>Masuk</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm text-black dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            checked={effectiveSabtuMasuk === false}
                            onChange={() =>
                              setProgramSabtuMasuk(
                                paket.sabtuMasuk === false ? null : false
                              )
                            }
                            className="h-4 w-4 rounded accent-blue-800 cursor-pointer"
                          />
                          <span>Libur</span>
                        </label>
                      </div>
                    </div>

                    {/* Lokasi Pelatihan Per Program */}
                    <div className="border-t border-slate-200 pt-3 space-y-1.5 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-black dark:text-white">
                          Lokasi Pelatihan
                        </span>
                        <span className="text-[11px] text-black/60 dark:text-slate-400">
                          Default: BPVP Banda Aceh
                        </span>
                      </div>
                      <SearchableSelect
                        value={programLokasiId}
                        onChange={setProgramLokasiId}
                        options={lokasiSelectOptions}
                        placeholder="BPVP Banda Aceh (Default)"
                        searchPlaceholder="Cari lokasi pelatihan..."
                        emptyText="Tidak ada lokasi terdaftar."
                        disabled={!canEdit || Boolean(paket.deletedAt)}
                        searchable
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>

                    {/* ID Training / Batch SISNAKER (Opsional) */}
                    <div className="border-t border-slate-200 pt-3 space-y-1.5 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="program-sisnaker-id"
                          className="text-xs font-bold text-black dark:text-white"
                        >
                          ID Training SISNAKER
                        </label>
                        <span className="text-[11px] text-black/60 dark:text-slate-400">
                          Opsional (Manual)
                        </span>
                      </div>
                      <input
                        id="program-sisnaker-id"
                        type="text"
                        value={programSisnakerId}
                        disabled={!canEdit || Boolean(paket.deletedAt)}
                        onChange={(e) => setProgramSisnakerId(e.target.value)}
                        placeholder="Contoh: 43438fcf-d869-4d29-a471-2b4c2ee9f9bc"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800/50"
                      />
                      <p className="text-[11px] text-black/60 dark:text-slate-400">
                        Digunakan untuk pencocokan peserta di menu Peserta
                        Daftar Ulang via API Kemnaker.
                      </p>
                    </div>
                  </div>

                  {/* Pengaturan Instruktur Program (Tabel + Toggle Utama) */}
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-slate-800">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-black dark:text-white">
                          Instruktur Program ({programInstrukturs.length})
                        </div>
                        <p className="text-[11px] text-black/60 dark:text-slate-400">
                          Aktifkan toggle untuk menentukan 1 Instruktur Utama.
                        </p>
                      </div>
                      {canEdit && !paket.deletedAt && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInstId("");
                            setAddInstModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
                        >
                          <IconPlusFill className="h-3.5 w-3.5" />
                          Tambah Instruktur
                        </button>
                      )}
                    </div>

                    {/* Tabel Instruktur Terpilih */}
                    <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="max-h-60 overflow-y-auto visible-scrollbar">
                        <table className="w-full border-collapse text-xs">
                          <thead className="sticky top-0 bg-slate-100 font-bold text-black dark:bg-slate-800 dark:text-white">
                            <tr>
                              <th className="w-9 border-b border-slate-200 px-2 py-2 text-center dark:border-slate-700">
                                No
                              </th>
                              <th className="border-b border-slate-200 px-2.5 py-2 text-left dark:border-slate-700">
                                Instruktur
                              </th>
                              <th className="w-20 border-b border-slate-200 px-2 py-2 text-center dark:border-slate-700">
                                Utama
                              </th>
                              {canEdit && !paket.deletedAt && (
                                <th className="w-24 border-b border-slate-200 px-2 py-2 text-center dark:border-slate-700">
                                  Aksi
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {programInstrukturs.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={canEdit && !paket.deletedAt ? 4 : 3}
                                  className="px-3 py-5 text-center text-black/55 dark:text-slate-400"
                                >
                                  Belum ada instruktur ditambahkan.
                                </td>
                              </tr>
                            ) : (
                              programInstrukturs.map((inst, idx) => {
                                const isUtama = inst.peran === "UTAMA";
                                return (
                                  <tr
                                    key={inst.key}
                                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/40"
                                  >
                                    <td className="px-2 py-2 text-center text-black dark:text-slate-200">
                                      {idx + 1}
                                    </td>
                                    <td className="px-2.5 py-2 text-left">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-black dark:text-white">
                                          {inst.nama}
                                        </span>
                                        <span
                                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                            inst.source === "SIMPEG"
                                              ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                          }`}
                                        >
                                          {inst.source === "SIMPEG"
                                            ? "SIMPEG"
                                            : "Outsourcing"}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-black/60 dark:text-slate-400 mt-0.5">
                                        {inst.subtitle}
                                      </div>
                                    </td>
                                    <td className="px-2 py-2 text-center">
                                      <button
                                        type="button"
                                        role="switch"
                                        aria-checked={isUtama}
                                        aria-label={`Jadikan ${inst.nama} sebagai Instruktur Utama`}
                                        disabled={!canEdit || Boolean(paket.deletedAt)}
                                        onClick={() => handleSetUtama(inst.key)}
                                        title={
                                          isUtama
                                            ? "Instruktur Utama aktif"
                                            : "Aktifkan untuk menjadikan Instruktur Utama"
                                        }
                                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                          isUtama
                                            ? "bg-blue-800 dark:bg-blue-600"
                                            : "bg-slate-300 dark:bg-slate-700"
                                        } ${
                                          canEdit && !paket.deletedAt
                                            ? "cursor-pointer"
                                            : "cursor-default opacity-70"
                                        }`}
                                      >
                                        <span
                                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                            isUtama
                                              ? "translate-x-4.5"
                                              : "translate-x-0.5"
                                          }`}
                                        />
                                      </button>
                                    </td>
                                    {canEdit && !paket.deletedAt && (
                                      <td className="px-2 py-2 text-center">
                                        <button
                                          type="button"
                                          aria-label={`Hapus ${inst.nama}`}
                                          onClick={() =>
                                            handleRemoveInstruktur(inst.key)
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                                        >
                                          <IconTrashFill className="h-3 w-3" />
                                          Hapus
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>

                {/* KOLOM KANAN: SEMUA BULAN KALENDER PROGRAM DALAM SATU FRAME */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-black dark:text-white">
                          Kalender Penyesuaian Hari ({programMonths.length} Bulan)
                        </span>
                        {previewSchedule && (
                          <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
                            Metode:{" "}
                            {getProgramMetode(
                              previewSchedule.effectiveDates,
                              customOnlineDates,
                              customOfflineDates
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-black/60 dark:text-slate-400 mt-0.5">
                        {calendarClickMode === "ONLINE"
                          ? "Klik tanggal masa program (abu-abu) untuk menandai sesi Online."
                          : calendarClickMode === "OFFLINE"
                            ? "Klik tanggal masa program (abu-abu) untuk menandai sesi Offline."
                            : "Klik tanggal untuk meliburkan hari kerja atau membuat tanggal merah masuk."}
                      </p>
                    </div>

                    {canEdit && !paket.deletedAt && (
                      <div className="flex flex-col gap-1.5 w-full sm:w-56 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCalendarClickMode("HOLIDAY")}
                          className={`flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            calendarClickMode === "HOLIDAY"
                              ? "border-blue-800 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200"
                              : "border-slate-200 bg-white text-black/75 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          }`}
                        >
                          <span>Tandai Libur / Masuk</span>
                          {calendarClickMode === "HOLIDAY" && (
                            <span className="h-2 w-2 rounded-full bg-blue-700 dark:bg-blue-400" />
                          )}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCalendarClickMode("ONLINE")}
                            className={`flex-1 flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              calendarClickMode === "ONLINE"
                                ? "border-rose-500 bg-rose-500 text-white"
                                : "border-slate-200 bg-white text-black/75 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            }`}
                          >
                            <span>Tandai Online</span>
                          </button>
                          {calendarClickMode === "ONLINE" && previewSchedule && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomOnlineDates([
                                  ...previewSchedule.effectiveDates,
                                ]);
                                setCustomOfflineDates([]);
                              }}
                              title="Tandai seluruh masa program menjadi Online"
                              className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-200 cursor-pointer shrink-0"
                            >
                              Semua
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCalendarClickMode("OFFLINE")}
                            className={`flex-1 flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              calendarClickMode === "OFFLINE"
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-white text-black/75 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            }`}
                          >
                            <span>Tandai Offline</span>
                          </button>
                          {calendarClickMode === "OFFLINE" && previewSchedule && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomOfflineDates([
                                  ...previewSchedule.effectiveDates,
                                ]);
                                setCustomOnlineDates([]);
                              }}
                              title="Tandai seluruh masa program menjadi Offline"
                              className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 cursor-pointer shrink-0"
                            >
                              Semua
                            </button>
                          )}
                        </div>
                      </div>
                    )}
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
                              !effectiveSabtuMasuk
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
                              dow === 0 || (!effectiveSabtuMasuk && dow === 6);
                            const holiday = holidayMap.get(dateKey);
                            const isCustomMasuk =
                              customMasukDates.includes(dateKey);
                            const isCustomLibur =
                              customLiburDates.includes(dateKey);
                            const isEffective = effectiveDateSet.has(dateKey);
                            const isOnline =
                              isEffective && customOnlineDates.includes(dateKey);
                            const isOffline =
                              isEffective &&
                              !isOnline &&
                              customOfflineDates.includes(dateKey);

                            let cellClass =
                              "border border-slate-200 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
                            let statusLabel =
                              "Di luar masa program — Klik untuk liburkan";

                            if (isOnline) {
                              cellClass = `border border-rose-400 bg-rose-200 text-rose-950 font-bold hover:bg-rose-300 dark:border-rose-500 dark:bg-rose-700/70 dark:text-rose-50${
                                isCustomMasuk ? " ring-2 ring-blue-400" : ""
                              }`;
                              statusLabel =
                                "Pelatihan Online — Klik untuk ubah";
                            } else if (isOffline) {
                              cellClass = `border border-emerald-500 bg-emerald-200 text-emerald-950 font-bold hover:bg-emerald-300 dark:border-emerald-500 dark:bg-emerald-700/70 dark:text-emerald-50${
                                isCustomMasuk ? " ring-2 ring-blue-400" : ""
                              }`;
                              statusLabel =
                                "Pelatihan Offline — Klik untuk ubah";
                            } else if (isCustomMasuk) {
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
                                "border border-slate-300 bg-slate-200 text-slate-900 font-bold hover:bg-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600";
                              statusLabel =
                                calendarClickMode === "ONLINE"
                                  ? "Masa Program — Klik untuk tandai Online"
                                  : calendarClickMode === "OFFLINE"
                                    ? "Masa Program — Klik untuk tandai Offline"
                                    : "Masa Program (Belum ditandai Online/Offline) — Klik untuk liburkan";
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
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-2.5 text-[11.5px] text-black/75 dark:border-slate-800 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700" />
                      <span>Masa Program</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-200 dark:border-emerald-500 dark:bg-emerald-700/70" />
                      <span>Offline</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-rose-400 bg-rose-200 dark:border-rose-500 dark:bg-rose-700/70" />
                      <span>Online</span>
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
                    customLiburDates.length > 0 ||
                    customOnlineDates.length > 0 ||
                    customOfflineDates.length > 0) && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-black dark:text-slate-200">
                          Penyesuaian Aktif (
                          {customMasukDates.length +
                            customLiburDates.length +
                            customOnlineDates.length +
                            customOfflineDates.length}
                          )
                        </span>
                        {canEdit && !paket.deletedAt && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomMasukDates([]);
                              setCustomLiburDates([]);
                              setCustomOnlineDates([]);
                              setCustomOfflineDates([]);
                            }}
                            className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-400 cursor-pointer"
                          >
                            Reset Semua
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {customOfflineDates.map((d) => (
                          <button
                            key={`off-${d}`}
                            type="button"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            onClick={() =>
                              setCustomOfflineDates((prev) =>
                                prev.filter((item) => item !== d)
                              )
                            }
                            title="Klik untuk hapus tanda Offline"
                            className="rounded-md bg-emerald-200 px-2 py-0.5 font-semibold text-emerald-950 hover:bg-emerald-300 dark:bg-emerald-700/70 dark:text-emerald-100 cursor-pointer"
                          >
                            Offline: {formatDateOnlyId(d)} &times;
                          </button>
                        ))}
                        {customOnlineDates.map((d) => (
                          <button
                            key={`on-${d}`}
                            type="button"
                            disabled={!canEdit || Boolean(paket.deletedAt)}
                            onClick={() =>
                              setCustomOnlineDates((prev) =>
                                prev.filter((item) => item !== d)
                              )
                            }
                            title="Klik untuk kembalikan ke Offline"
                            className="rounded-md bg-rose-200 px-2 py-0.5 font-semibold text-rose-950 hover:bg-rose-300 dark:bg-rose-700/70 dark:text-rose-100 cursor-pointer"
                          >
                            Online: {formatDateOnlyId(d)} &times;
                          </button>
                        ))}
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

      {/* Sub-Modal: Tambah Instruktur Program (Pencarian Tunggal SIMPEG & Outsourcing) */}
      {detailTarget && addInstModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-black dark:text-white">
                  Tambah Instruktur Program
                </h3>
                <p className="text-xs text-black/65 dark:text-slate-400 mt-0.5">
                  Cari pegawai SIMPEG maupun instruktur outsourcing dalam satu kolom pencarian.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setAddInstModalOpen(false)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <label className="block text-[13.5px] font-semibold text-black dark:text-white">
                Pilih Instruktur (SIMPEG / Outsourcing){" "}
                <span className="text-rose-600">*</span>
              </label>
              <SearchableSelect
                value={selectedInstId}
                onChange={setSelectedInstId}
                options={availableInstrukturOptions}
                placeholder="Ketik nama, NIP, atau asal instansi..."
                searchPlaceholder="Cari nama pegawai SIMPEG atau outsourcing..."
                emptyText="Tidak ada instruktur tersedia atau semua sudah ditambahkan."
                searchable
                clearable
                showResetOption={false}
              />
              <p className="text-xs text-black/60 dark:text-slate-400">
                {programInstrukturs.length === 0
                  ? "Instruktur pertama yang ditambahkan akan otomatis berstatus sebagai Instruktur Utama."
                  : "Instruktur baru berstatus Pengganti (dapat dijadikan Utama melalui toggle di tabel)."}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setAddInstModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!selectedInstId}
                onClick={handleAddInstruktur}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-5 py-2 text-[13.5px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <IconPlusFill className="h-4 w-4" />
                Tambahkan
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

      {/* Modal Preview & Download Matrix Jadwal A4 */}
      <PaketMatrixPreviewModal
        open={matrixPreviewOpen}
        onClose={() => setMatrixPreviewOpen(false)}
        paket={paket}
        programs={linkedPrograms}
        holidays={holidays}
      />
    </div>
  );
}
