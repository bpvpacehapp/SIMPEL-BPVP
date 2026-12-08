"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  FileCheck2,
  KeyRound,
  Eye,
  EyeOff,
  ClipboardPaste,
} from "lucide-react";
import {
  IconArrowLeftFill,
  IconCloseFill,
  IconDownloadFill,
  IconRefreshFill,
  IconSearchFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { FilePreviewViewer } from "@/components/ui/FilePreviewViewer";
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
    membutuhkanAssesment: boolean;
    assesmentWajib: boolean;
  };
  programLink: {
    id: string;
    kelas: number;
    code: string | null;
    title: string;
    vocationalName: string | null;
    totalDuration: number;
    lokasiNama: string;
    sisnakerTrainingId: string | null;
  };
}

type BerkasKey =
  | "ktp"
  | "ijazah"
  | "assesmen"
  | "formulirPendaftaran"
  | "screenshotInstagram";

type StatusPenerimaan =
  | "BELUM_DIPUTUSKAN"
  | "DITERIMA"
  | "TIDAK_DITERIMA";

const BERKAS_ITEMS: Array<{
  key: BerkasKey;
  apiJenis: string[];
  shortLabel: string;
  fullLabel: string;
}> = [
  {
    key: "ktp",
    apiJenis: ["KTP", "ktp"],
    shortLabel: "KTP",
    fullLabel: "KTP (PDF/Gambar)",
  },
  {
    key: "ijazah",
    apiJenis: ["IJAZAH", "ijazah"],
    shortLabel: "Ijazah",
    fullLabel: "Ijazah Terakhir",
  },
  {
    key: "assesmen",
    apiJenis: ["ASSESMEN", "assesmen"],
    shortLabel: "Asesmen",
    fullLabel: "Dokumen Asesmen",
  },
  {
    key: "formulirPendaftaran",
    apiJenis: ["FORMULIR_PENDAFTARAN", "formulirPendaftaran"],
    shortLabel: "Formulir",
    fullLabel: "Formulir Pendaftaran",
  },
  {
    key: "screenshotInstagram",
    apiJenis: ["SCREENSHOT_INSTAGRAM", "screenshotInstagram"],
    shortLabel: "Instagram",
    fullLabel: "Bukti Follow Instagram",
  },
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatPhone08(phone?: string | null): string {
  if (!phone) return "-";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "-";
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  if (digits.startsWith("8")) return `0${digits}`;
  return digits;
}

function formatWaktuDaftar(
  iso?: string,
  fallback?: string
): { tanggal: string; jam: string } {
  let d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) {
    if (fallback) {
      const m = fallback.match(
        /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/
      );
      if (m) {
        const [, dd, mm, yyyy, hh, min] = m;
        d = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00+07:00`);
      }
    }
  }
  if (!d || Number.isNaN(d.getTime())) {
    return { tanggal: fallback || "-", jam: "" };
  }
  const tanggal = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  const jamRaw = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return { tanggal, jam: `${jamRaw} WIB` };
}

function getPesertaStatusInfo(r: DaftarUlangSubmissionItem): {
  label: string;
  badgeClass: string;
  tooltip?: string;
} {
  if (r.statusPenerimaan === "DITERIMA") {
    return {
      label: "Diterima",
      badgeClass:
        "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    };
  }
  if (r.statusPenerimaan === "TIDAK_DITERIMA") {
    return {
      label: "Ditolak",
      badgeClass:
        "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
      tooltip: r.alasanDitolak ? `Alasan: ${r.alasanDitolak}` : "Ditolak",
    };
  }
  if (r.kelengkapanBerkas === "LENGKAP") {
    return {
      label: "Berkas Lengkap",
      badgeClass:
        "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    };
  }
  const anyChecked = Object.values(r.berkasChecklist || {}).some(Boolean);
  if (anyChecked) {
    return {
      label: "Belum Lengkap",
      badgeClass:
        "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    label: "Menunggu",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
}

export function PesertaDaftarUlangProgramClient({
  userRole,
  paket,
  programLink,
}: PesertaDaftarUlangProgramClientProps) {
  const canEdit = userRole !== "USER";
  const isSuperAdmin = userRole === "SUPER_ADMIN";
  const { showToast } = useToast();

  const [rows, setRows] = useState<DaftarUlangSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingSimpel, setSyncingSimpel] = useState(false);
  const [syncingSisnaker, setSyncingSisnaker] = useState(false);

  const [sourceMode, setSourceMode] = useState<"live" | "local">("live");
  const [statusFilter, setStatusFilter] = useState<"aktif" | "terhapus" | "semua">("aktif");
  const [actualSource, setActualSource] = useState<
    "live" | "local" | "local_fallback"
  >("live");
  const [liveError, setLiveError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<DaftarUlangSubmissionItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 25;

  // Modal Cek Data + Checklist Mandiri + Keputusan Penerimaan
  const [cekTarget, setCekTarget] =
    useState<DaftarUlangSubmissionItem | null>(null);
  const [draftChecklist, setDraftChecklist] = useState<
    Record<string, boolean>
  >({});
  const [draftStatusPenerimaan, setDraftStatusPenerimaan] =
    useState<StatusPenerimaan>("BELUM_DIPUTUSKAN");
  const [draftAlasanDitolak, setDraftAlasanDitolak] = useState("");
  const [cekActiveFileType, setCekActiveFileType] = useState<BerkasKey>("ktp");
  const [savingChecklist, setSavingChecklist] = useState(false);

  // Panel Preview Geser di samping tabel
  const [previewTarget, setPreviewTarget] =
    useState<DaftarUlangSubmissionItem | null>(null);
  const [activeFileType, setActiveFileType] = useState<BerkasKey>("ktp");
  const [savingQuickCheck, setSavingQuickCheck] = useState(false);

  // Modal Input Bearer Token SISNAKER
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [savingToken, setSavingToken] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [retrySisnakerAfterToken, setRetrySisnakerAfterToken] =
    useState(false);

  const fetchTokenStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/sisnaker");
      const json = await res.json();
      if (res.ok && json.success) {
        setHasToken(Boolean(json.hasToken));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchPeserta = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        paketId: paket.id,
        paketPelatihanProgramId: programLink.id,
        q: search,
        source: sourceMode,
        status: isSuperAdmin ? statusFilter : "aktif",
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
      const nextRows: DaftarUlangSubmissionItem[] = json.data || [];
      setRows(nextRows);
      setTotal(json.total || 0);
      setActualSource(json.source || "live");
      setLiveError(json.liveError || null);

      // Sinkronkan previewTarget jika sedang terbuka
      setPreviewTarget((prev) =>
        prev ? nextRows.find((r) => r.id === prev.id) || prev : null
      );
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
  }, [paket.id, programLink.id, search, sourceMode, statusFilter, isSuperAdmin, page, showToast]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/verify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalId: deleteTarget.id,
          submission: deleteTarget,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menghapus data peserta.");
      }
      showToast({
        type: "success",
        title: "Peserta Dihapus",
        message: json.message || `${deleteTarget.nama} berhasil dihapus.`,
      });
      if (previewTarget?.id === deleteTarget.id) setPreviewTarget(null);
      setDeleteTarget(null);
      void fetchPeserta();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menghapus",
        message: toUserFriendlyMessage(error, "Gagal menghapus data peserta."),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRestore = async (row: DaftarUlangSubmissionItem) => {
    setRestoringId(row.id);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/verify", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          externalId: row.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal memulihkan data peserta.");
      }
      showToast({
        type: "success",
        title: "Peserta Dipulihkan",
        message: json.message || `${row.nama} berhasil dipulihkan.`,
      });
      void fetchPeserta();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Memulihkan",
        message: toUserFriendlyMessage(error, "Gagal memulihkan data peserta."),
      });
    } finally {
      setRestoringId(null);
    }
  };

  useEffect(() => {
    void fetchTokenStatus();
  }, [fetchTokenStatus]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchPeserta();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchPeserta]);

  const handleSyncProgram = async () => {
    setSyncingSimpel(true);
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
        title: "Sinkronisasi SIMPEL Berhasil",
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
      setSyncingSimpel(false);
    }
  };

  const handleSyncSisnaker = async () => {
    if (!programLink.sisnakerTrainingId) {
      showToast({
        type: "error",
        title: "ID SISNAKER Belum Diisi",
        message:
          "Isi ID Training SISNAKER terlebih dahulu pada menu Paket Pelatihan > Detail Program.",
      });
      return;
    }

    setSyncingSisnaker(true);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/sisnaker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paketPelatihanId: paket.id,
          paketPelatihanProgramId: programLink.id,
        }),
      });
      const json = await res.json();

      if (res.status === 401 || json.needsToken) {
        const errText =
          json.message ||
          "Token Bearer SISNAKER telah expired, salah, atau tidak memiliki akses. Silakan masukkan token baru.";
        setHasToken(false);
        setRetrySisnakerAfterToken(true);
        setTokenInput("");
        setShowToken(false);
        setTokenError(errText);
        setTokenModalOpen(true);
        showToast({
          type: "error",
          title: "Token SISNAKER Expired / Tidak Valid",
          message: errText,
        });
        return;
      }

      if (!res.ok) {
        const errorTitles: Record<string, string> = {
          TIMEOUT: "Koneksi SISNAKER Timeout",
          SERVER_UNREACHABLE: "Server SISNAKER Tidak Terjangkau",
          SERVER_DOWN: "Server SISNAKER Sedang Gangguan",
          NOT_FOUND: "ID Training Tidak Ditemukan",
          RATE_LIMIT: "Terlalu Banyak Permintaan",
          INVALID_RESPONSE: "Respon SISNAKER Tidak Valid",
        };
        showToast({
          type: "error",
          title:
            (json.errorCode && errorTitles[json.errorCode]) ||
            "Gagal Sinkron SISNAKER",
          message:
            json.message || "Gagal melakukan sinkronisasi dengan SISNAKER.",
        });
        return;
      }

      showToast({
        type: "success",
        title: "Sinkron SISNAKER Berhasil",
        message: json.message,
      });
      void fetchPeserta();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Sinkron SISNAKER",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kesalahan saat menyinkronkan data dengan API Kemnaker."
        ),
      });
    } finally {
      setSyncingSisnaker(false);
    }
  };

  const handlePasteToken = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.replace(/^Bearer\s+/i, "").trim();
      if (!cleaned) {
        showToast({
          type: "error",
          title: "Clipboard Kosong",
          message: "Tidak ada teks token di clipboard Anda.",
        });
        return;
      }
      setTokenInput(cleaned);
      setTokenError(null);
    } catch {
      showToast({
        type: "error",
        title: "Gagal Membaca Clipboard",
        message: "Izinkan akses clipboard atau tempel manual dengan Ctrl+V.",
      });
    }
  };

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedToken = tokenInput.replace(/^Bearer\s+/i, "").trim();
    if (!cleanedToken) return;
    setSavingToken(true);
    setTokenError(null);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/sisnaker", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cleanedToken }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menyimpan Bearer Token.");
      }
      setHasToken(true);
      setTokenModalOpen(false);
      setTokenInput("");
      setShowToken(false);
      showToast({
        type: "success",
        title: "Token Disimpan",
        message: json.message || "Bearer Token SISNAKER berhasil disimpan.",
      });
      if (retrySisnakerAfterToken) {
        setRetrySisnakerAfterToken(false);
        void handleSyncSisnaker();
      }
    } catch (error) {
      const msg = toUserFriendlyMessage(error, "Token tidak valid.");
      setTokenError(msg);
      showToast({
        type: "error",
        title: "Gagal Menyimpan Token",
        message: msg,
      });
    } finally {
      setSavingToken(false);
    }
  };

  const openCekData = (row: DaftarUlangSubmissionItem) => {
    setCekTarget(row);
    setDraftChecklist({
      ktp: Boolean(row.berkasChecklist?.ktp),
      ijazah: Boolean(row.berkasChecklist?.ijazah),
      assesmen: Boolean(row.berkasChecklist?.assesmen),
      formulirPendaftaran: Boolean(row.berkasChecklist?.formulirPendaftaran),
      screenshotInstagram: Boolean(row.berkasChecklist?.screenshotInstagram),
    });
    setDraftStatusPenerimaan(row.statusPenerimaan || "BELUM_DIPUTUSKAN");
    setDraftAlasanDitolak(row.alasanDitolak || "");
    const firstAvailable = BERKAS_ITEMS.find((b) =>
      row.files.some((f) => b.apiJenis.includes(f.jenis))
    );
    setCekActiveFileType(firstAvailable?.key || "ktp");
  };

  const handleSaveCekData = async () => {
    if (!cekTarget) return;
    setSavingChecklist(true);
    try {
      const cleanedAlasan =
        draftStatusPenerimaan === "TIDAK_DITERIMA"
          ? draftAlasanDitolak.trim() || null
          : null;
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/verify", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalId: cekTarget.id,
          submission: cekTarget,
          berkasChecklist: draftChecklist,
          statusPenerimaan: draftStatusPenerimaan,
          alasanDitolak: cleanedAlasan,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menyimpan verifikasi peserta.");
      }
      showToast({
        type: "success",
        title: "Verifikasi Disimpan",
        message: `Data & status ${cekTarget.nama} berhasil diperbarui.`,
      });
      setCekTarget(null);
      void fetchPeserta();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan",
        message: toUserFriendlyMessage(error, "Gagal menyimpan verifikasi."),
      });
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleToggleQuickChecklist = async (
    row: DaftarUlangSubmissionItem,
    key: BerkasKey,
    nextVal: boolean
  ) => {
    if (!canEdit) return;
    const nextChecklist = {
      ktp: Boolean(row.berkasChecklist?.ktp),
      ijazah: Boolean(row.berkasChecklist?.ijazah),
      assesmen: Boolean(row.berkasChecklist?.assesmen),
      formulirPendaftaran: Boolean(row.berkasChecklist?.formulirPendaftaran),
      screenshotInstagram: Boolean(row.berkasChecklist?.screenshotInstagram),
      [key]: nextVal,
    };

    // Optimistic update agar UI & Cek Data langsung sinkron
    setRows((prev) =>
      prev.map((item) =>
        item.id === row.id ? { ...item, berkasChecklist: nextChecklist } : item
      )
    );
    setPreviewTarget((prev) =>
      prev && prev.id === row.id
        ? { ...prev, berkasChecklist: nextChecklist }
        : prev
    );
    if (cekTarget?.id === row.id) {
      setDraftChecklist(nextChecklist);
    }

    setSavingQuickCheck(true);
    try {
      const res = await fetch("/api/pelatihan/peserta-daftar-ulang/verify", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          externalId: row.id,
          submission: row,
          berkasChecklist: nextChecklist,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gagal menyimpan checklist berkas.");
      }
      const updatedKelengkapan = json.data?.kelengkapanBerkas;
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? {
                ...item,
                isSynced: true,
                berkasChecklist: nextChecklist,
                kelengkapanBerkas: updatedKelengkapan ?? item.kelengkapanBerkas,
              }
            : item
        )
      );
      setPreviewTarget((prev) =>
        prev && prev.id === row.id
          ? {
              ...prev,
              isSynced: true,
              berkasChecklist: nextChecklist,
              kelengkapanBerkas: updatedKelengkapan ?? prev.kelengkapanBerkas,
            }
          : prev
      );
    } catch (error) {
      // Rollback jika gagal
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, berkasChecklist: row.berkasChecklist }
            : item
        )
      );
      setPreviewTarget((prev) =>
        prev && prev.id === row.id
          ? { ...prev, berkasChecklist: row.berkasChecklist }
          : prev
      );
      showToast({
        type: "error",
        title: "Gagal Menyimpan Checklist",
        message: toUserFriendlyMessage(error, "Gagal memperbarui checklist."),
      });
    } finally {
      setSavingQuickCheck(false);
    }
  };

  const openPreviewPanel = (row: DaftarUlangSubmissionItem) => {
    setPreviewTarget(row);
    // Pilih tab awal sesuai file pertama yang tersedia atau KTP
    const firstAvailable = BERKAS_ITEMS.find((b) =>
      row.files.some((f) => b.apiJenis.includes(f.jenis))
    );
    setActiveFileType(firstAvailable?.key || "ktp");
  };

  const activePreviewFile = useMemo(() => {
    if (!previewTarget) return null;
    const spec = BERKAS_ITEMS.find((b) => b.key === activeFileType);
    if (!spec) return null;
    return (
      previewTarget.files.find((f) => spec.apiJenis.includes(f.jenis)) || null
    );
  }, [previewTarget, activeFileType]);

  const activeCekPreviewFile = useMemo(() => {
    if (!cekTarget) return null;
    const spec = BERKAS_ITEMS.find((b) => b.key === cekActiveFileType);
    if (!spec) return null;
    return (
      cekTarget.files.find((f) => spec.apiJenis.includes(f.jenis)) || null
    );
  }, [cekTarget, cekActiveFileType]);

  const { sort, toggleSort, sortedItems: sortedRows } = useTableSort(rows, {
    sisnaker: (r) => Boolean(r.terverifikasiSisnaker),
    nama: (r) => r.nama,
    nik: (r) => r.nik,
    email: (r) => r.email,
    waktu: (r) => r.createdAtIso || r.createdAt,
    berkas: (r) => getPesertaStatusInfo(r).label,
    lokal: (r) => Boolean(r.isSynced),
  });

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const isPreviewOpen = Boolean(previewTarget);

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
          </div>
          <p className="text-sm text-black/70 dark:text-slate-300">
            {paket.jenisPelatihanNama} &bull; Batch {toRoman(paket.batch)}{" "}
            ({paket.tahun}) &bull; Lokasi:{" "}
            <span className="font-semibold text-black dark:text-white">
              {programLink.lokasiNama}
            </span>
            {programLink.sisnakerTrainingId && (
              <>
                {" "}
                &bull; ID SISNAKER:{" "}
                <span className="font-mono text-xs font-semibold text-blue-800 dark:text-blue-300">
                  {programLink.sisnakerTrainingId}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setRetrySisnakerAfterToken(false);
                  setTokenInput("");
                  setTokenError(null);
                  setShowToken(false);
                  setTokenModalOpen(true);
                }}
                title="Atur / perbarui Bearer Token SISNAKER"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                <span>{hasToken ? "Token SISNAKER" : "Set Token"}</span>
              </button>

              <button
                type="button"
                disabled={syncingSimpel}
                onClick={() => void handleSyncProgram()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <IconRefreshFill
                  className={`h-4 w-4 ${syncingSimpel ? "animate-spin" : ""}`}
                />
                <span>
                  {syncingSimpel ? "Menyimpan..." : "Sinkronkan ke SIMPEL"}
                </span>
              </button>

              <button
                type="button"
                disabled={syncingSisnaker}
                onClick={() => void handleSyncSisnaker()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                <IconRefreshFill
                  className={`h-4 w-4 ${syncingSisnaker ? "animate-spin" : ""}`}
                />
                <span>
                  {syncingSisnaker ? "Mencocokkan..." : "Sinkron SISNAKER"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {actualSource === "local_fallback" && liveError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          Server Form Daftar Ulang tidak terjangkau ({liveError}). Menampilkan
          data yang sudah tersimpan di database lokal SIMPEL.
        </div>
      )}

      {/* Split Layout: Tabel (Kiri) + Panel Preview Geser (Kanan) */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <div
          className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 transition-all duration-300 ease-out ${
            isPreviewOpen ? "lg:w-[57%]" : "lg:w-full"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="relative min-w-[220px] flex-1">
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

            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                  {(
                    [
                      { key: "aktif", label: "Aktif" },
                      { key: "terhapus", label: "Terhapus" },
                      { key: "semua", label: "Semua" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setStatusFilter(st.key);
                        setPage(1);
                      }}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        statusFilter === st.key
                          ? "bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}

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
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead className="bg-slate-100 text-[13px] font-bold text-black dark:bg-slate-800 dark:text-white text-center">
                <tr>
                  <SortableTh
                    label="SISNAKER"
                    sortKey="sisnaker"
                    sort={sort}
                    onSort={toggleSort}
                    title="Status Verifikasi SISNAKER"
                    className="w-24 px-2.5 py-3.5"
                  />
                  <th className="w-12 border-b border-slate-200 px-2.5 py-3.5 dark:border-slate-700">
                    No
                  </th>
                  <SortableTh
                    label="Nama Peserta"
                    sortKey="nama"
                    sort={sort}
                    onSort={toggleSort}
                    align="left"
                    className="px-3 py-3.5 min-w-[180px]"
                  />
                  <SortableTh
                    label="NIK"
                    sortKey="nik"
                    sort={sort}
                    onSort={toggleSort}
                    className="w-40 px-3 py-3.5 whitespace-nowrap"
                  />
                  <SortableTh
                    label="Email"
                    sortKey="email"
                    sort={sort}
                    onSort={toggleSort}
                    align="left"
                    className="px-3 py-3.5 min-w-[170px]"
                  />
                  <th className="w-36 border-b border-slate-200 px-3 py-3.5 dark:border-slate-700 whitespace-nowrap">
                    No. HP
                  </th>
                  <SortableTh
                    label="Waktu Daftar"
                    sortKey="waktu"
                    sort={sort}
                    onSort={toggleSort}
                    className="w-40 px-3 py-3.5 whitespace-nowrap"
                  />
                  <SortableTh
                    label="Status"
                    sortKey="berkas"
                    sort={sort}
                    onSort={toggleSort}
                    className="w-36 px-2.5 py-3.5 whitespace-nowrap"
                  />
                  <SortableTh
                    label="Status Lokal"
                    sortKey="lokal"
                    sort={sort}
                    onSort={toggleSort}
                    className="w-32 px-2.5 py-3.5 whitespace-nowrap"
                  />
                  <th className="border-b border-slate-200 px-3 py-3.5 dark:border-slate-700 whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading && rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                    >
                      <IconRefreshFill className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-600" />
                      <span>Memuat data peserta daftar ulang...</span>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                    >
                      Belum ada peserta yang melakukan daftar ulang pada program
                      ini.
                    </td>
                  </tr>
                ) : (
                  sortedRows.map((r, idx) => {
                    const isPreviewSelected = previewTarget?.id === r.id;
                    const isDeleted = Boolean(r.deletedAt);
                    const statusInfo = getPesertaStatusInfo(r);
                    const waktu = formatWaktuDaftar(r.createdAtIso, r.createdAt);

                    return (
                      <tr
                        key={r.id}
                        className={`transition-colors ${
                          isDeleted
                            ? "bg-rose-50/40 dark:bg-rose-950/20"
                            : isPreviewSelected
                              ? "bg-blue-50/80 dark:bg-blue-950/30"
                              : "odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70"
                        }`}
                      >
                        <td className="px-2.5 py-3 text-center">
                          {r.terverifikasiSisnaker ? (
                            <span
                              title="Terverifikasi sinkron dengan SISNAKER"
                              className="inline-flex items-center justify-center"
                            >
                              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                            </span>
                          ) : (
                            <span
                              title="Belum sinkron / tidak ditemukan di SISNAKER"
                              className="inline-flex items-center justify-center"
                            >
                              <XCircle className="h-5 w-5 text-rose-500 dark:text-rose-400" />
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-3 text-center text-black dark:text-slate-200">
                          {(page - 1) * limit + idx + 1}
                        </td>
                        <td className="px-3 py-3 text-left">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-black dark:text-white">
                              {r.nama}
                            </span>
                            {isDeleted && (
                              <span className="rounded-md bg-rose-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                Terhapus
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs text-black dark:text-slate-200 whitespace-nowrap">
                          {r.nik}
                        </td>
                        <td className="px-3 py-3 text-left text-black dark:text-slate-200">
                          <div className="truncate max-w-[200px]" title={r.email}>
                            {r.email}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-mono text-xs text-black dark:text-slate-200 whitespace-nowrap">
                          {formatPhone08(r.noWhatsapp)}
                        </td>
                        <td className="px-3 py-3 text-center text-xs font-normal text-black dark:text-slate-200 whitespace-nowrap">
                          <div>{waktu.tanggal}</div>
                          {waktu.jam && <div>{waktu.jam}</div>}
                        </td>
                        <td className="px-2.5 py-3 text-center whitespace-nowrap">
                          <span
                            title={statusInfo.tooltip}
                            className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="px-2.5 py-3 text-center whitespace-nowrap">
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
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openCekData(r)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                            >
                              <FileCheck2 className="h-3.5 w-3.5" />
                              Cek Data
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                isPreviewSelected
                                  ? setPreviewTarget(null)
                                  : openPreviewPanel(r)
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                                isPreviewSelected
                                  ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                                  : "border border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>
                            {isDeleted ? (
                              isSuperAdmin && (
                                <button
                                  type="button"
                                  disabled={restoringId === r.id}
                                  onClick={() => void handleRestore(r)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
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

          {/* Pagination */}
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={limit}
            onPageChange={setPage}
            itemLabel="peserta"
          />
        </div>

        {/* Panel Preview PDF Geser di Samping Tabel */}
        <div
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 transition-all duration-300 ease-out ${
            isPreviewOpen
              ? "w-full lg:w-[43%] opacity-100 translate-x-0"
              : "w-0 lg:w-0 opacity-0 translate-x-6 pointer-events-none border-0"
          }`}
        >
          {previewTarget && (
            <div className="flex flex-col h-[78vh]">
              {/* Header Panel Preview */}
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-black dark:text-white">
                    {previewTarget.nama}
                  </div>
                  <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400">
                    NIK: {previewTarget.nik}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  aria-label="Tutup preview"
                  className="rounded-lg p-1.5 text-black hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <IconCloseFill className="h-4 w-4" />
                </button>
              </div>

              {/* Toggle 5 Berkas + Checkbox Verifikasi Sejajar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center gap-1.5">
                  {BERKAS_ITEMS.map((item) => {
                    const hasFile = previewTarget.files.some((f) =>
                      item.apiJenis.includes(f.jenis)
                    );
                    const isChecked = Boolean(
                      previewTarget.berkasChecklist?.[item.key]
                    );
                    const isActive = activeFileType === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setActiveFileType(item.key)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? "bg-blue-800 text-white dark:bg-blue-600"
                            : hasFile
                              ? "border border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              : "border border-dashed border-slate-300 bg-white/50 text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
                        }`}
                      >
                        <span>{item.shortLabel}</span>
                        {isChecked && (
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              isActive
                                ? "text-emerald-300"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          />
                        )}
                        {!hasFile && (
                          <span className="text-[10px] opacity-75">(0)</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {canEdit && (
                  <label
                    title={`Tandai berkas ${BERKAS_ITEMS.find((b) => b.key === activeFileType)?.shortLabel} sesuai (otomatis sinkron ke Cek Data)`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-black shadow-2xs transition-colors hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-blue-600 cursor-pointer select-none shrink-0"
                  >
                    <input
                      type="checkbox"
                      disabled={savingQuickCheck}
                      checked={Boolean(
                        previewTarget.berkasChecklist?.[activeFileType]
                      )}
                      onChange={(e) =>
                        void handleToggleQuickChecklist(
                          previewTarget,
                          activeFileType,
                          e.target.checked
                        )
                      }
                      className="h-3.5 w-3.5 rounded accent-blue-700 cursor-pointer"
                    />
                    <span>{savingQuickCheck ? "Menyimpan..." : "Sesuai"}</span>
                  </label>
                )}
              </div>

              {/* Area Viewer File */}
              <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden">
                {activePreviewFile ? (
                  <FilePreviewViewer
                    url={`/api/pelatihan/peserta-daftar-ulang/files/${activePreviewFile.id}`}
                    fileName={activePreviewFile.namaAsli}
                    fileSizeLabel={formatFileSize(activePreviewFile.ukuran)}
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Berkas{" "}
                      {
                        BERKAS_ITEMS.find((b) => b.key === activeFileType)
                          ?.shortLabel
                      }{" "}
                      belum tersedia
                    </p>
                    <p className="mt-1">
                      Peserta belum mengunggah berkas ini atau gunakan tombol
                      toggle di atas untuk melihat berkas lainnya.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Cek Data, Checklist Mandiri, Preview File & Keputusan Penerimaan */}
      {cekTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-[2px]"
        >
          <div className="flex h-[92vh] max-h-[94vh] w-full max-w-[96vw] 2xl:max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-black dark:text-white">
                  Cek Data, Preview Berkas &amp; Keputusan Penerimaan
                </h2>
                <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
                  NIK: {cekTarget.nik}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCekTarget(null)}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-black hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-2">
              {/* Kolom Kiri: Biodata + Checklist Berkas + Keputusan Penerimaan */}
              <div className="space-y-4 overflow-y-auto px-6 py-5 text-[13px] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
                {/* Biodata Rapi */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      Nama Lengkap
                    </div>
                    <div className="mt-0.5 font-bold text-black dark:text-white">
                      {cekTarget.nama}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      NIK
                    </div>
                    <div className="mt-0.5 font-mono font-semibold text-black dark:text-white">
                      {cekTarget.nik}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      Tempat, Tanggal Lahir
                    </div>
                    <div className="mt-0.5 font-medium text-black dark:text-white">
                      {cekTarget.tempatLahir}, {cekTarget.tanggalLahir}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      Jenis Kelamin &amp; Pendidikan
                    </div>
                    <div className="mt-0.5 font-medium text-black dark:text-white">
                      {cekTarget.jenisKelamin} &bull;{" "}
                      {cekTarget.pendidikanTerakhir}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      WhatsApp / Kontak Darurat
                    </div>
                    <div className="mt-0.5 font-medium text-black dark:text-white">
                      {formatPhone08(cekTarget.noWhatsapp)} /{" "}
                      {formatPhone08(cekTarget.noDarurat)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                      Email
                    </div>
                    <div className="mt-0.5 font-medium text-black dark:text-white">
                      {cekTarget.email}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                    Alamat KTP &amp; Wilayah
                  </div>
                  <div className="mt-1 font-medium text-black dark:text-white">
                    {cekTarget.alamatKtp}
                  </div>
                  <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    Kel. {cekTarget.kelurahanNama}, Kec.{" "}
                    {cekTarget.kecamatanNama}, {cekTarget.kabupatenNama},{" "}
                    {cekTarget.provinsiNama}
                  </div>
                </div>

                {/* Checklist Mandiri Berkas */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
                        Checklist Verifikasi Berkas Mandiri
                      </div>
                      <span className="text-[11px] text-slate-700 dark:text-slate-300">
                        Centang jika isi berkas benar &amp; sesuai
                      </span>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const allChecked = BERKAS_ITEMS.every((b) =>
                            Boolean(draftChecklist[b.key])
                          );
                          const nextVal = !allChecked;
                          setDraftChecklist({
                            ktp: nextVal,
                            ijazah: nextVal,
                            assesmen: nextVal,
                            formulirPendaftaran: nextVal,
                            screenshotInstagram: nextVal,
                          });
                        }}
                        className="rounded-lg border border-blue-700 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
                      >
                        {BERKAS_ITEMS.every((b) =>
                          Boolean(draftChecklist[b.key])
                        )
                          ? "Batal Centang Semua"
                          : "Centang Semua"}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {BERKAS_ITEMS.map((item) => {
                      const isAsesmen = item.key === "assesmen";
                      const isRequired = isAsesmen
                        ? paket.membutuhkanAssesment && paket.assesmentWajib
                        : true;
                      const uploadedFile = cekTarget.files.find((f) =>
                        item.apiJenis.includes(f.jenis)
                      );
                      const isPreviewing = cekActiveFileType === item.key;

                      return (
                        <div
                          key={item.key}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                            isPreviewing
                              ? "border-blue-400 bg-blue-50/60 dark:border-blue-700 dark:bg-blue-950/30"
                              : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60"
                          }`}
                        >
                          <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-[180px]">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={Boolean(draftChecklist[item.key])}
                              onChange={(e) =>
                                setDraftChecklist((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded accent-blue-700 cursor-pointer"
                            />
                            <div>
                              <div className="text-xs font-bold text-black dark:text-white">
                                {item.fullLabel}{" "}
                                <span
                                  className={`ml-1 text-[10px] font-semibold ${
                                    isRequired
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-slate-500"
                                  }`}
                                >
                                  ({isRequired ? "Wajib" : "Opsional"})
                                </span>
                              </div>
                              <div className="text-[11px] text-black/60 dark:text-slate-400">
                                {uploadedFile
                                  ? `${uploadedFile.namaAsli} (${formatFileSize(uploadedFile.ukuran)})`
                                  : "Belum ada file diunggah"}
                              </div>
                            </div>
                          </label>

                          {uploadedFile && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setCekActiveFileType(item.key)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  isPreviewing
                                    ? "bg-blue-800 text-white dark:bg-blue-600"
                                    : "border border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                }`}
                              >
                                <Eye className="h-3 w-3" />
                                Preview
                              </button>
                              <a
                                href={`/api/pelatihan/peserta-daftar-ulang/files/${uploadedFile.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-700 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                              >
                                <IconDownloadFill className="h-3 w-3" />
                                Buka
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Keputusan Penerimaan */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wide text-black dark:text-white">
                      Keputusan Penerimaan Peserta
                    </div>
                    <span className="text-[11px] text-slate-700 dark:text-slate-300">
                      Tentukan status kelulusan / penerimaan peserta
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setDraftStatusPenerimaan("BELUM_DIPUTUSKAN")
                      }
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                        draftStatusPenerimaan === "BELUM_DIPUTUSKAN"
                          ? "border-slate-700 bg-slate-800 text-white dark:border-slate-300 dark:bg-slate-200 dark:text-slate-900"
                          : "border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      Belum Diputuskan
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraftStatusPenerimaan("DITERIMA")}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                        draftStatusPenerimaan === "DITERIMA"
                          ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                          : "border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Diterima
                    </button>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => setDraftStatusPenerimaan("TIDAK_DITERIMA")}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                        draftStatusPenerimaan === "TIDAK_DITERIMA"
                          ? "border-rose-700 bg-rose-700 text-white shadow-sm"
                          : "border-rose-300 bg-rose-50/70 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                      }`}
                    >
                      <XCircle className="h-4 w-4" />
                      Ditolak
                    </button>
                  </div>

                  {draftStatusPenerimaan === "TIDAK_DITERIMA" && (
                    <div className="pt-1">
                      <label className="mb-1.5 block text-xs font-bold text-rose-800 dark:text-rose-300">
                        Alasan Ditolak
                      </label>
                      <textarea
                        rows={3}
                        disabled={!canEdit}
                        value={draftAlasanDitolak}
                        onChange={(e) => setDraftAlasanDitolak(e.target.value)}
                        placeholder="Tuliskan alasan penolakan peserta (mis. berkas KTP buram, usia tidak memenuhi syarat, dll.)..."
                        className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs text-black outline-none placeholder:text-slate-400 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/20 dark:border-rose-800 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Kolom Kanan: Preview File Langsung */}
              <div className="flex flex-col bg-slate-100 dark:bg-slate-950 min-h-[380px] lg:min-h-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BERKAS_ITEMS.map((item) => {
                      const hasFile = cekTarget.files.some((f) =>
                        item.apiJenis.includes(f.jenis)
                      );
                      const isActive = cekActiveFileType === item.key;
                      const isChecked = Boolean(draftChecklist[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setCekActiveFileType(item.key)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? "bg-blue-800 text-white dark:bg-blue-600"
                              : hasFile
                                ? "border border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                : "border border-dashed border-slate-300 bg-white/50 text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
                          }`}
                        >
                          <span>{item.shortLabel}</span>
                          {isChecked && (
                            <CheckCircle2
                              className={`h-3.5 w-3.5 ${
                                isActive
                                  ? "text-emerald-300"
                                  : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            />
                          )}
                          {!hasFile && (
                            <span className="text-[10px] opacity-75">(0)</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-black shadow-2xs transition-colors hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-blue-600 cursor-pointer select-none shrink-0">
                      <input
                        type="checkbox"
                        checked={Boolean(draftChecklist[cekActiveFileType])}
                        onChange={(e) =>
                          setDraftChecklist((prev) => ({
                            ...prev,
                            [cekActiveFileType]: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded accent-blue-700 cursor-pointer"
                      />
                      <span>Sesuai</span>
                    </label>
                  )}
                </div>

                {activeCekPreviewFile ? (
                  <FilePreviewViewer
                    url={`/api/pelatihan/peserta-daftar-ulang/files/${activeCekPreviewFile.id}`}
                    fileName={activeCekPreviewFile.namaAsli}
                    fileSizeLabel={formatFileSize(activeCekPreviewFile.ukuran)}
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Berkas{" "}
                      {
                        BERKAS_ITEMS.find((b) => b.key === cekActiveFileType)
                          ?.shortLabel
                      }{" "}
                      belum tersedia
                    </p>
                    <p className="mt-1">
                      Peserta belum mengunggah berkas ini atau pilih tab berkas
                      lain di atas.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setCekTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                Tutup
              </button>
              {canEdit && (
                <button
                  type="button"
                  disabled={savingChecklist}
                  onClick={() => void handleSaveCekData()}
                  className="rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  {savingChecklist ? "Menyimpan..." : "Simpan Verifikasi"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Input Bearer Token SISNAKER */}
      {tokenModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-amber-600" />
                <div>
                  <h2 className="text-base font-bold text-black dark:text-white">
                    Bearer Token API SISNAKER (Kemnaker)
                  </h2>
                  <p className="text-xs text-black/60 dark:text-slate-400">
                    Token disimpan terenkripsi dan dipakai bersama untuk pegawai
                    berizin.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTokenModalOpen(false);
                  setRetrySisnakerAfterToken(false);
                  setTokenError(null);
                  setShowToken(false);
                }}
                aria-label="Tutup modal"
                className="rounded-lg p-1.5 text-black hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveToken} className="p-6 space-y-4">
              {tokenError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {tokenError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold text-black dark:text-white">
                  Bearer Token
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950">
                  <span className="shrink-0 select-none border-r border-slate-300 bg-slate-100 px-3 py-2.5 font-mono text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    Bearer
                  </span>
                  <input
                    type={showToken ? "text" : "password"}
                    required
                    value={tokenInput}
                    onChange={(e) => {
                      setTokenInput(e.target.value);
                      if (tokenError) setTokenError(null);
                    }}
                    placeholder="Masukkan Token..."
                    className="min-w-0 flex-1 bg-transparent px-3 py-2.5 font-mono text-xs text-black outline-none placeholder:text-slate-400 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    title={showToken ? "Sembunyikan token" : "Lihat token"}
                    className="shrink-0 px-2.5 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-black dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {showToken ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePasteToken()}
                    title="Tempel token dari clipboard"
                    className="shrink-0 border-l border-slate-200 px-2.5 py-2.5 text-slate-700 hover:bg-slate-100 hover:text-black dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ClipboardPaste className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Cukup tempel token tanpa awalan <code>Bearer</code>.
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setTokenModalOpen(false);
                    setRetrySisnakerAfterToken(false);
                    setTokenError(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingToken || !tokenInput.trim()}
                  className="rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  {savingToken
                    ? "Menyimpan..."
                    : retrySisnakerAfterToken
                      ? "Sinkronkan"
                      : "Simpan Token"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Soft Delete Peserta */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-black dark:text-white">
              Hapus Data Peserta Daftar Ulang?
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-black/75 dark:text-slate-300">
              Data peserta{" "}
              <span className="font-semibold text-black dark:text-white">
                {deleteTarget.nama}
              </span>{" "}
              (NIK: <span className="font-mono">{deleteTarget.nik}</span>) akan
              dihapus sementara (soft delete) dan masih dapat dipulihkan kembali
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
