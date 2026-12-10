"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { useRouter } from "next/navigation";
import {
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Minus,
  Plus,
  Save,
  UploadCloud,
  User,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  IconArrowLeftFill,
  IconEditFill,
  IconSearchFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";
import { useToast } from "@/components/providers/ToastProvider";
import { SortableTh, useTableSort } from "@/components/ui/SortableTh";
import { toRoman } from "@/lib/training-schedule";

interface PaketDetailInfo {
  id: string;
  tahun: number;
  batch: number;
  jenisPelatihanNama: string;
  isActive: boolean;
  durasiMenit: number;
  waktuMulai: string | null;
  waktuSelesai: string | null;
}

interface QuestionRow {
  nomor: number;
  pertanyaan: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  kunciJawaban: string;
}

interface AnswerDetailItem {
  no: number;
  idSoal: number;
  jawaban: string | null;
  benar: boolean;
  poin: number;
}

interface ParticipantRow {
  id: string;
  nik: string;
  namaLengkap: string;
  jenisKelamin: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  nomorWhatsapp: string;
  emailSiapKerja: string;
  kodePendaftaranSiapKerja: string;
  pendidikanTerakhir: string;
  menempuhPendidikan: boolean;
  totalSoal: number;
  dijawab: number;
  benar: number;
  salah: number;
  tidakDijawab: number;
  nilaiAkhir: number;
  jawabanJson: AnswerDetailItem[];
  submittedAt: string;
}

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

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

function parseCsvQuestions(text: string): QuestionRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  return lines.slice(1).map((line, idx) => {
    const cols = parseLine(line);
    return {
      nomor: Number(cols[0]) > 0 ? Number(cols[0]) : idx + 1,
      pertanyaan: cols[1] ?? "",
      opsiA: cols[2] ?? "",
      opsiB: cols[3] ?? "",
      opsiC: cols[4] ?? "",
      opsiD: cols[5] ?? "",
      kunciJawaban: (cols[6] ?? "A").trim().toUpperCase(),
    };
  });
}

export function TesPelatihanDetailClient({
  paket,
  initialQuestions,
  initialParticipants,
}: {
  paket: PaketDetailInfo;
  initialQuestions: QuestionRow[];
  initialParticipants: ParticipantRow[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  // Status aktif
  const [isActive, setIsActive] = useState(paket.isActive);
  const [togglingActive, setTogglingActive] = useState(false);
  const [confirmDeactivateOpen, setConfirmDeactivateOpen] = useState(false);

  // Jadwal & Timer (dengan deteksi perubahan agar tombol Simpan disable jika sudah tersimpan)
  const initialWaktuMulai = toLocalDatetimeInput(paket.waktuMulai);
  const initialWaktuSelesai = toLocalDatetimeInput(paket.waktuSelesai);
  const initialDurasi = paket.durasiMenit || 60;

  const [savedSchedule, setSavedSchedule] = useState({
    waktuMulai: initialWaktuMulai,
    waktuSelesai: initialWaktuSelesai,
    durasiMenit: initialDurasi,
  });
  const [waktuMulai, setWaktuMulai] = useState(initialWaktuMulai);
  const [waktuSelesai, setWaktuSelesai] = useState(initialWaktuSelesai);
  const [durasiMenit, setDurasiMenit] = useState(initialDurasi);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const isScheduleDirty =
    waktuMulai !== savedSchedule.waktuMulai ||
    waktuSelesai !== savedSchedule.waktuSelesai ||
    durasiMenit !== savedSchedule.durasiMenit;

  // Bank Soal
  const [savedQuestions, setSavedQuestions] =
    useState<QuestionRow[]>(initialQuestions);
  const [questions, setQuestions] = useState<QuestionRow[]>(initialQuestions);
  const [savingQuestions, setSavingQuestions] = useState(false);

  const isQuestionsDirty =
    JSON.stringify(questions) !== JSON.stringify(savedQuestions);
  const hasUnsavedChanges = isScheduleDirty || isQuestionsDirty;

  // Callback navigasi jika ada perubahan belum tersimpan
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false);

  // Modal Tambah Soal Manual
  const [addQuestionModalOpen, setAddQuestionModalOpen] = useState(false);
  const [newQuestionDraft, setNewQuestionDraft] = useState<QuestionRow>({
    nomor: 1,
    pertanyaan: "",
    opsiA: "",
    opsiB: "",
    opsiC: "",
    opsiD: "",
    kunciJawaban: "A",
  });

  // Inline Edit langsung pada card soal yang dipilih
  const [inlineEditingIndex, setInlineEditingIndex] = useState<number | null>(
    null
  );
  const [inlineDraft, setInlineDraft] = useState<QuestionRow | null>(null);
  const [deleteQuestionIndex, setDeleteQuestionIndex] = useState<number | null>(
    null
  );

  // Modal Upload Soal (Drag & Drop / Pilih File)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<QuestionRow[] | null>(
    null
  );
  const [uploadedFileName, setUploadedFileName] = useState("");

  // Data Peserta (Grid Kanan)
  const [participantSearch, setParticipantSearch] = useState("");
  const [viewDataParticipant, setViewDataParticipant] =
    useState<ParticipantRow | null>(null);
  const [viewScoreParticipant, setViewScoreParticipant] =
    useState<ParticipantRow | null>(null);

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    if (!q) return initialParticipants;
    return initialParticipants.filter(
      (p) =>
        p.namaLengkap.toLowerCase().includes(q) ||
        p.nik.toLowerCase().includes(q)
    );
  }, [initialParticipants, participantSearch]);

  const {
    sort: participantSort,
    toggleSort: toggleParticipantSort,
    sortedItems: sortedParticipants,
  } = useTableSort(filteredParticipants, {
    nama: (p) => p.namaLengkap,
    skor: (p) => p.nilaiAkhir,
  });

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href === window.location.pathname) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setPendingHref(href);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedChanges]);

  const handleSaveAndLeave = async () => {
    if (!pendingHref) return;
    setSavingBeforeLeave(true);
    try {
      if (isScheduleDirty) {
        const res = await fetch(
          `/api/pelatihan/tes-pelatihan/${paket.id}/config`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              durasiMenit: Number(durasiMenit) || 60,
              waktuMulai: waktuMulai ? new Date(waktuMulai).toISOString() : null,
              waktuSelesai: waktuSelesai
                ? new Date(waktuSelesai).toISOString()
                : null,
            }),
          }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Gagal menyimpan jadwal.");
        setSavedSchedule({
          waktuMulai,
          waktuSelesai,
          durasiMenit: Number(durasiMenit) || 60,
        });
      }

      if (isQuestionsDirty && questions.length > 0) {
        const res = await fetch(
          `/api/pelatihan/tes-pelatihan/${paket.id}/questions`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questions }),
          }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Gagal menyimpan soal.");
        setSavedQuestions(questions);
      }

      const targetUrl = pendingHref;
      setPendingHref(null);
      showToast({
        type: "success",
        title: "Perubahan Disimpan",
        message: "Seluruh perubahan berhasil disimpan.",
      });
      router.push(targetUrl);
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setSavingBeforeLeave(false);
    }
  };

  const handleDiscardAndLeave = () => {
    if (!pendingHref) return;
    const targetUrl = pendingHref;
    setPendingHref(null);
    router.push(targetUrl);
  };

  const executeToggleActive = async () => {
    setTogglingActive(true);
    try {
      const res = await fetch(
        `/api/pelatihan/tes-pelatihan/${paket.id}/config`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !isActive }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal mengubah status.");
      setIsActive(!isActive);
      setConfirmDeactivateOpen(false);
      showToast({
        type: "success",
        title: !isActive ? "Paket Diaktifkan" : "Paket Dinonaktifkan",
        message: json.message,
      });
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Mengubah Status",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setTogglingActive(false);
    }
  };

  const handleToggleClick = () => {
    if (isActive) {
      setConfirmDeactivateOpen(true);
      return;
    }
    void executeToggleActive();
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isScheduleDirty) return;
    setSavingSchedule(true);
    try {
      const res = await fetch(
        `/api/pelatihan/tes-pelatihan/${paket.id}/config`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            durasiMenit: Number(durasiMenit) || 60,
            waktuMulai: waktuMulai ? new Date(waktuMulai).toISOString() : null,
            waktuSelesai: waktuSelesai
              ? new Date(waktuSelesai).toISOString()
              : null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal menyimpan jadwal.");
      setSavedSchedule({
        waktuMulai,
        waktuSelesai,
        durasiMenit: Number(durasiMenit) || 60,
      });
      showToast({
        type: "success",
        title: "Jadwal & Timer Disimpan",
        message: json.message,
      });
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const openAddQuestionModal = () => {
    setNewQuestionDraft({
      nomor: questions.length + 1,
      pertanyaan: "",
      opsiA: "",
      opsiB: "",
      opsiC: "",
      opsiD: "",
      kunciJawaban: "A",
    });
    setAddQuestionModalOpen(true);
  };

  const handleAddQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !newQuestionDraft.pertanyaan.trim() ||
      !newQuestionDraft.opsiA.trim() ||
      !newQuestionDraft.opsiB.trim() ||
      !newQuestionDraft.opsiC.trim() ||
      !newQuestionDraft.opsiD.trim()
    ) {
      showToast({
        type: "error",
        title: "Data Soal Belum Lengkap",
        message: "Pertanyaan dan seluruh opsi A–D wajib diisi.",
      });
      return;
    }

    setQuestions((prev) => [
      ...prev,
      { ...newQuestionDraft, nomor: prev.length + 1 },
    ]);
    setAddQuestionModalOpen(false);
  };

  const startInlineEdit = (index: number) => {
    const target = questions[index];
    if (!target) return;
    setInlineEditingIndex(index);
    setInlineDraft({ ...target });
  };

  const saveInlineEdit = () => {
    if (inlineEditingIndex === null || !inlineDraft) return;
    if (
      !inlineDraft.pertanyaan.trim() ||
      !inlineDraft.opsiA.trim() ||
      !inlineDraft.opsiB.trim() ||
      !inlineDraft.opsiC.trim() ||
      !inlineDraft.opsiD.trim()
    ) {
      showToast({
        type: "error",
        title: "Data Soal Belum Lengkap",
        message: "Pertanyaan dan seluruh opsi A–D wajib diisi.",
      });
      return;
    }
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === inlineEditingIndex ? { ...inlineDraft, nomor: q.nomor } : q
      )
    );
    setInlineEditingIndex(null);
    setInlineDraft(null);
  };

  const handleSoftDeleteQuestion = (index: number) => {
    if (inlineEditingIndex === index) {
      setInlineEditingIndex(null);
      setInlineDraft(null);
    }
    setQuestions((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((q, idx) => ({ ...q, nomor: idx + 1 }))
    );
  };

  const handleDownloadTemplate = () => {
    const csv = [
      "nomor,pertanyaan,opsiA,opsiB,opsiC,opsiD,kunciJawaban",
      '1,"Contoh pertanyaan pilihan ganda?","Jawaban A","Jawaban B","Jawaban C","Jawaban D",A',
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-soal-tes-pelatihan.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const processUploadedFile = async (file: File) => {
    setUploadedFileName(file.name);
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      try {
        const parsed = JSON.parse(text) as QuestionRow[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setUploadedPreview(parsed);
          return;
        }
      } catch {
        showToast({
          type: "error",
          title: "Format JSON Tidak Valid",
          message: "Pastikan file JSON berisi array soal yang sesuai.",
        });
        return;
      }
    }
    const parsedCsv = parseCsvQuestions(text);
    if (parsedCsv.length === 0) {
      showToast({
        type: "error",
        title: "File Kosong / Tidak Valid",
        message: "Gunakan template CSV atau JSON yang sesuai.",
      });
      return;
    }
    setUploadedPreview(parsedCsv);
  };

  const applyUploadedQuestions = () => {
    if (!uploadedPreview || uploadedPreview.length === 0) return;
    setQuestions(
      uploadedPreview.map((q, idx) => ({
        ...q,
        nomor: idx + 1,
      }))
    );
    setUploadModalOpen(false);
    setUploadedPreview(null);
    setUploadedFileName("");
    showToast({
      type: "success",
      title: "File Soal Dimuat",
      message: `${uploadedPreview.length} soal dimuat. Klik Simpan & Sinkronkan untuk menyimpan ke database.`,
    });
  };

  const handleSaveQuestions = async () => {
    if (questions.length === 0) return;
    setSavingQuestions(true);
    try {
      const res = await fetch(
        `/api/pelatihan/tes-pelatihan/${paket.id}/questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questions }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal menyimpan soal.");
      setSavedQuestions(questions);
      showToast({
        type: "success",
        title: "Soal Disimpan",
        message: json.message,
      });
      router.refresh();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan Soal",
        message: error instanceof Error ? error.message : "Terjadi kesalahan.",
      });
    } finally {
      setSavingQuestions(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header konsisten dengan PesertaDaftarUlangPaketClient */}
      <div className="space-y-2">
        <div>
          <Link
            href="/pelatihan/tes-pelatihan"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            <IconArrowLeftFill className="h-4 w-4" />
            Kembali
          </Link>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
          {paket.jenisPelatihanNama} Batch {toRoman(paket.batch)} ({paket.tahun}
          )
        </h1>
      </div>

      {/* 4 Card Informasi di Atas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Peserta
            </p>
            <p className="mt-1 text-2xl font-bold text-black dark:text-white">
              {initialParticipants.length}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Soal
            </p>
            <p className="mt-1 text-2xl font-bold text-black dark:text-white">
              {questions.length}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center">
            <FileText className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Timeline Pengerjaan
            </p>
            <p className="mt-1 text-sm font-bold text-black dark:text-white">
              {savedSchedule.durasiMenit} Menit
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {savedSchedule.waktuMulai || savedSchedule.waktuSelesai
                ? `${formatDateTime(savedSchedule.waktuMulai)} – ${formatDateTime(savedSchedule.waktuSelesai)}`
                : "Jadwal belum dibatasi"}
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Status Aktif Soal
            </p>
            <p
              className={`mt-1 text-base font-bold ${
                isActive
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {isActive ? "Aktif" : "Nonaktif"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={isActive ? "Nonaktifkan Soal" : "Aktifkan Soal"}
            disabled={togglingActive}
            onClick={handleToggleClick}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 disabled:opacity-50 ${
              isActive
                ? "bg-emerald-600"
                : "bg-slate-300 dark:bg-slate-700"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                isActive ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Layout 2 Grid Rasio 55:45 */}
      <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-6 items-start">
        {/* Grid Kiri (55%): Jadwal/Timer + Bank Soal */}
        <div className="space-y-6 min-w-0">
          {/* Jadwal & Waktu Pengerjaan sejajar dengan tombol Simpan */}
          <form
            onSubmit={handleSaveSchedule}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center gap-2 text-[15px] font-bold text-black dark:text-white">
              <CalendarClock className="h-4 w-4 text-blue-800 dark:text-blue-400" />
              <span>Jadwal &amp; Waktu Pengerjaan</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto] items-end gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Tanggal Buka
                </label>
                <input
                  type="datetime-local"
                  value={waktuMulai}
                  onChange={(e) => setWaktuMulai(e.target.value)}
                  className="block w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs bg-white dark:bg-slate-950"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Tanggal Tutup
                </label>
                <input
                  type="datetime-local"
                  value={waktuSelesai}
                  onChange={(e) => setWaktuSelesai(e.target.value)}
                  className="block w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Waktu (Menit)
                </label>
                <div className="flex h-9 items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden">
                  <button
                    type="button"
                    aria-label="Kurangi waktu"
                    onClick={() =>
                      setDurasiMenit((d) => Math.max(5, d - 5))
                    }
                    className="h-full px-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-r border-slate-300 dark:border-slate-700 cursor-pointer flex items-center justify-center"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Waktu pengerjaan dalam menit"
                    value={durasiMenit}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "");
                      if (!digits) {
                        setDurasiMenit(5);
                        return;
                      }
                      setDurasiMenit(
                        Math.max(5, Math.min(300, Number(digits)))
                      );
                    }}
                    className="w-12 h-full text-center text-xs font-bold text-black dark:text-white bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Tambah waktu"
                    onClick={() =>
                      setDurasiMenit((d) => Math.min(300, d + 5))
                    }
                    className="h-full px-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-l border-slate-300 dark:border-slate-700 cursor-pointer flex items-center justify-center"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={!isScheduleDirty || savingSchedule}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-800 px-3.5 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-900 disabled:opacity-45 disabled:cursor-not-allowed dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingSchedule ? "Menyimpan..." : "Simpan"}</span>
              </button>
            </div>
          </form>

          {/* Bank Soal */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-black dark:text-white">
                  Bank Soal
                </h2>
                <p className="text-xs text-black/60 dark:text-slate-400">
                  Klik Edit langsung pada soal untuk mengubah, atau simpan
                  perubahan ke database.
                </p>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openAddQuestionModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-3 py-1.5 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Soal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedPreview(null);
                    setUploadedFileName("");
                    setUploadModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>Upload Soal</span>
                </button>
                <button
                  type="button"
                  disabled={savingQuestions || questions.length === 0}
                  onClick={handleSaveQuestions}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[12.5px] font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {savingQuestions ? "Menyimpan..." : "Simpan Soal"}
                  </span>
                </button>
              </div>
            </div>

            {/* Daftar Soal dengan Scrollbar yang Terlihat Jelas */}
            <div className="p-4 h-[480px] overflow-y-scroll space-y-3 bg-slate-50/50 dark:bg-slate-950/40 [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-track]:bg-slate-200 dark:[&::-webkit-scrollbar-track]:bg-slate-800 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400 dark:[&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-slate-500">
              {questions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-12 text-center text-xs text-slate-500">
                  Belum ada soal pada paket ini. Klik{" "}
                  <strong>Tambah Soal</strong> atau{" "}
                  <strong>Upload Soal</strong> untuk mulai mengisi.
                </div>
              ) : (
                questions.map((q, idx) => {
                  const isEditingThis = inlineEditingIndex === idx;
                  return (
                    <div
                      key={`${q.nomor}-${idx}`}
                      className={`rounded-xl border bg-white dark:bg-slate-900 p-4 transition-colors ${
                        isEditingThis
                          ? "border-blue-600 ring-2 ring-blue-500/15"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                      }`}
                    >
                      {isEditingThis && inlineDraft ? (
                        <div className="space-y-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-blue-800 dark:text-blue-400">
                              Edit Soal Nomor {q.nomor}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineEditingIndex(null);
                                  setInlineDraft(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-black hover:bg-slate-100 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Batal</span>
                              </button>
                              <button
                                type="button"
                                onClick={saveInlineEdit}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-blue-900 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Terapkan</span>
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={inlineDraft.pertanyaan}
                            onChange={(e) =>
                              setInlineDraft((d) =>
                                d ? { ...d, pertanyaan: e.target.value } : d
                              )
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(["A", "B", "C", "D"] as const).map((optKey) => {
                              const field = `opsi${optKey}` as
                                | "opsiA"
                                | "opsiB"
                                | "opsiC"
                                | "opsiD";
                              return (
                                <div key={optKey} className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold shrink-0">
                                    {optKey}
                                  </span>
                                  <input
                                    type="text"
                                    value={inlineDraft[field]}
                                    onChange={(e) =>
                                      setInlineDraft((d) =>
                                        d ? { ...d, [field]: e.target.value } : d
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              );
                            })}
                          </div>

                          <div className="space-y-1.5">
                            <span className="block font-semibold">
                              Jawaban Benar:
                            </span>
                            <div className="grid grid-cols-4 gap-2">
                              {(["A", "B", "C", "D"] as const).map((optKey) => {
                                const checked =
                                  inlineDraft.kunciJawaban === optKey;
                                return (
                                  <label
                                    key={optKey}
                                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold cursor-pointer transition-colors ${
                                      checked
                                        ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() =>
                                        setInlineDraft((d) =>
                                          d
                                            ? { ...d, kunciJawaban: optKey }
                                            : d
                                        )
                                      }
                                      className="h-3.5 w-3.5 accent-emerald-600 cursor-pointer"
                                    />
                                    <span>{optKey}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-md bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-xs font-bold shrink-0">
                                {q.nomor}
                              </span>
                              <p className="text-[13px] font-semibold text-slate-900 dark:text-white leading-relaxed">
                                {q.pertanyaan}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startInlineEdit(idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-800 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-blue-800 transition-colors hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
                              >
                                <IconEditFill className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteQuestionIndex(idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                              >
                                <IconTrashFill className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            {(
                              [
                                ["A", q.opsiA],
                                ["B", q.opsiB],
                                ["C", q.opsiC],
                                ["D", q.opsiD],
                              ] as const
                            ).map(([key, text]) => {
                              const isCorrect = q.kunciJawaban === key;
                              return (
                                <div
                                  key={key}
                                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                                    isCorrect
                                      ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                      : "border-slate-200 bg-slate-50/70 text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300"
                                  }`}
                                >
                                  <span
                                    className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold shrink-0 ${
                                      isCorrect
                                        ? "bg-emerald-600 text-white"
                                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                    }`}
                                  >
                                    {key}
                                  </span>
                                  <span className="truncate">{text}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Grid Kanan (45%): Data Peserta (Konsisten dengan tabel SIMPEL + Kolom Skor) */}
        <div className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 space-y-3 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[15px] font-bold text-black dark:text-white">
                    Data Peserta
                  </h2>
                  <p className="mt-0.5 text-xs text-black/60 dark:text-slate-400">
                    Daftar peserta yang telah menyelesaikan tes.
                  </p>
                </div>
              </div>
              <div className="relative">
                <IconSearchFill className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Cari nama atau NIK peserta..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-[13px] text-black placeholder:text-slate-400 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[640px] overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#94a3b8_#e2e8f0]">
              <table className="w-full border-collapse text-[13px]">
                <thead className="bg-slate-100 text-[13.5px] font-bold text-black dark:bg-slate-800 dark:text-white text-center sticky top-0 z-10">
                  <tr>
                    <th className="w-12 border-b border-slate-200 px-3 py-3 dark:border-slate-700">
                      No
                    </th>
                    <SortableTh
                      label="Nama Peserta"
                      sortKey="nama"
                      sort={participantSort}
                      onSort={toggleParticipantSort}
                      align="left"
                      className="px-3 py-3"
                    />
                    <SortableTh
                      label="Skor"
                      sortKey="skor"
                      sort={participantSort}
                      onSort={toggleParticipantSort}
                      className="w-20 px-2 py-3"
                    />
                    <th className="border-b border-slate-200 px-3 py-3 dark:border-slate-700 text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sortedParticipants.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-12 text-center text-black/60 dark:text-slate-400"
                      >
                        Belum ada peserta yang mengumpulkan tes.
                      </td>
                    </tr>
                  ) : (
                    sortedParticipants.map((p, idx) => (
                      <tr
                        key={p.id}
                        className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/40 dark:odd:bg-slate-900 dark:even:bg-slate-800/40 dark:hover:bg-slate-800/70 transition-colors"
                      >
                        <td className="px-3 py-3 text-center text-black dark:text-slate-200">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-black dark:text-white">
                            {p.namaLengkap}
                          </div>
                          <div className="text-[11px] text-black/60 dark:text-slate-400">
                            NIK: {p.nik}
                          </div>
                        </td>
                        <td className="px-2 py-3 text-center">
                          <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                            {p.nilaiAkhir}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewDataParticipant(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-black shadow-xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <User className="h-3.5 w-3.5" />
                              <span>Lihat Data</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewScoreParticipant(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                            >
                              <Award className="h-3.5 w-3.5" />
                              <span>Lihat Skor</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Tambah Soal Manual (Bersih & Lega) */}
      <Dialog
        open={addQuestionModalOpen}
        onClose={() => setAddQuestionModalOpen(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-4">
              <DialogTitle className="text-lg font-bold text-black dark:text-white">
                Tambah Soal Nomor {questions.length + 1}
              </DialogTitle>
              <button
                type="button"
                onClick={() => setAddQuestionModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddQuestionSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Pertanyaan
                </label>
                <textarea
                  rows={3}
                  value={newQuestionDraft.pertanyaan}
                  onChange={(e) =>
                    setNewQuestionDraft((d) => ({
                      ...d,
                      pertanyaan: e.target.value,
                    }))
                  }
                  placeholder="Tulis pertanyaan dengan jelas..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(["A", "B", "C", "D"] as const).map((optKey) => {
                  const field = `opsi${optKey}` as
                    | "opsiA"
                    | "opsiB"
                    | "opsiC"
                    | "opsiD";
                  return (
                    <div key={optKey}>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Opsi {optKey}
                      </label>
                      <input
                        type="text"
                        value={newQuestionDraft[field]}
                        onChange={(e) =>
                          setNewQuestionDraft((d) => ({
                            ...d,
                            [field]: e.target.value,
                          }))
                        }
                        placeholder={`Masukkan jawaban opsi ${optKey}`}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5 text-slate-700 dark:text-slate-300">
                  Jawaban Benar
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(["A", "B", "C", "D"] as const).map((optKey) => {
                    const checked = newQuestionDraft.kunciJawaban === optKey;
                    return (
                      <label
                        key={optKey}
                        className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-sm font-semibold transition-colors cursor-pointer ${
                          checked
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewQuestionDraft((d) => ({
                              ...d,
                              kunciJawaban: optKey,
                            }))
                          }
                          className="h-4 w-4 accent-emerald-600 cursor-pointer"
                        />
                        <span>Opsi {optKey}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddQuestionModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  Tambahkan Soal
                </button>
              </div>
            </form>
          </DialogPanel>
        </div>
      </Dialog>

      {/* Modal Upload Soal (Drag & Drop + Pilih File) */}
      <Dialog
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg font-bold text-black dark:text-white">
                Upload Bank Soal
              </DialogTitle>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void processUploadedFile(file);
              }}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                isDragging
                  ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30"
                  : "border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40"
              }`}
            >
              <UploadCloud className="h-10 w-10 mx-auto text-blue-800 dark:text-blue-400 mb-3" />
              <p className="text-sm font-semibold text-black dark:text-white">
                Seret &amp; lepas file soal ke sini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Mendukung format <strong>.CSV</strong> atau{" "}
                <strong>.JSON</strong>
              </p>

              <label className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer">
                <FileSpreadsheet className="h-4 w-4" />
                <span>Pilih File</span>
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processUploadedFile(file);
                  }}
                  className="hidden"
                />
              </label>

              {uploadedFileName && (
                <div className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  File terpilih: {uploadedFileName} (
                  {uploadedPreview?.length ?? 0} soal)
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Template CSV</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!uploadedPreview || uploadedPreview.length === 0}
                  onClick={applyUploadedQuestions}
                  className="rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
                >
                  Muat Soal
                </button>
              </div>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      {/* Modal Konfirmasi Nonaktifkan Paket */}
      <Dialog
        open={confirmDeactivateOpen}
        onClose={() => setConfirmDeactivateOpen(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <DialogTitle className="text-lg font-bold text-black dark:text-white">
              Batalkan Aktivasi Paket Tes?
            </DialogTitle>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Apakah Anda yakin ingin menonaktifkan{" "}
              <strong className="text-black dark:text-white">
                {paket.jenisPelatihanNama} Batch {toRoman(paket.batch)} (
                {paket.tahun})
              </strong>
              ? Paket ini tidak akan muncul di halaman tes online peserta.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={togglingActive}
                onClick={() => setConfirmDeactivateOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={togglingActive}
                onClick={executeToggleActive}
                className="rounded-lg bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {togglingActive ? "Memproses..." : "Ya, Nonaktifkan"}
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      {/* Modal Lihat Data Peserta (Terstruktur & Nyaman Dibaca) */}
      <Dialog
        open={Boolean(viewDataParticipant)}
        onClose={() => setViewDataParticipant(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-blue-800 text-white flex items-center justify-center shrink-0">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-base font-bold text-black dark:text-white truncate">
                    {viewDataParticipant?.namaLengkap}
                  </DialogTitle>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    NIK: {viewDataParticipant?.nik} &bull; Dikirim{" "}
                    {formatDateTime(viewDataParticipant?.submittedAt ?? null)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setViewDataParticipant(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewDataParticipant && (
              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                {/* Kelompok 1: Identitas Kependudukan */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-100/80 dark:bg-slate-800/70 px-4 py-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    Identitas Kependudukan
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
                    <div className="p-3.5 space-y-3">
                      <div>
                        <dt className="text-slate-500">NIK</dt>
                        <dd className="font-semibold text-sm text-black dark:text-white mt-0.5 tabular-nums">
                          {viewDataParticipant.nik}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Nama Lengkap (Tanpa Gelar)</dt>
                        <dd className="font-semibold text-sm text-black dark:text-white mt-0.5">
                          {viewDataParticipant.namaLengkap}
                        </dd>
                      </div>
                    </div>
                    <div className="p-3.5 space-y-3">
                      <div>
                        <dt className="text-slate-500">Jenis Kelamin</dt>
                        <dd className="font-semibold text-sm text-black dark:text-white mt-0.5">
                          {viewDataParticipant.jenisKelamin}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Tempat, Tanggal Lahir</dt>
                        <dd className="font-semibold text-sm text-black dark:text-white mt-0.5">
                          {viewDataParticipant.tempatLahir},{" "}
                          {viewDataParticipant.tanggalLahir}
                        </dd>
                      </div>
                    </div>
                  </dl>
                  <div className="border-t border-slate-200 dark:border-slate-800 p-3.5">
                    <dt className="text-slate-500">Alamat Lengkap</dt>
                    <dd className="font-semibold text-sm text-black dark:text-white mt-0.5 leading-relaxed">
                      {viewDataParticipant.alamat}
                    </dd>
                  </div>
                </div>

                {/* Kelompok 2: Kontak & Akun SiapKerja */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-100/80 dark:bg-slate-800/70 px-4 py-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    Kontak &amp; Akun SIAPkerja
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
                    <div className="p-3.5">
                      <dt className="text-slate-500">Nomor WhatsApp</dt>
                      <dd className="font-semibold text-sm text-black dark:text-white mt-0.5 tabular-nums">
                        {viewDataParticipant.nomorWhatsapp}
                      </dd>
                    </div>
                    <div className="p-3.5">
                      <dt className="text-slate-500">Email SIAPkerja</dt>
                      <dd className="font-semibold text-sm text-black dark:text-white mt-0.5 break-all">
                        {viewDataParticipant.emailSiapKerja}
                      </dd>
                    </div>
                    <div className="p-3.5">
                      <dt className="text-slate-500">Kode Pendaftaran</dt>
                      <dd className="font-semibold text-sm text-blue-800 dark:text-blue-300 mt-0.5">
                        {viewDataParticipant.kodePendaftaranSiapKerja}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Kelompok 3: Pendidikan */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-100/80 dark:bg-slate-800/70 px-4 py-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    Latar Belakang Pendidikan
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
                    <div className="p-3.5">
                      <dt className="text-slate-500">Pendidikan Terakhir</dt>
                      <dd className="font-semibold text-sm text-black dark:text-white mt-0.5">
                        {viewDataParticipant.pendidikanTerakhir}
                      </dd>
                    </div>
                    <div className="p-3.5">
                      <dt className="text-slate-500">
                        Sedang Menempuh Pendidikan Dasar/Tinggi
                      </dt>
                      <dd className="mt-1">
                        <span
                          className={`inline-flex rounded-full px-3 py-0.5 text-xs font-semibold ${
                            viewDataParticipant.menempuhPendidikan
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {viewDataParticipant.menempuhPendidikan
                            ? "Iya"
                            : "Tidak"}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-3.5 flex justify-end bg-slate-50/70 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={() => setViewDataParticipant(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      {/* Modal Besar Lihat Skor & Jawaban Soal Peserta */}
      <Dialog
        open={Boolean(viewScoreParticipant)}
        onClose={() => setViewScoreParticipant(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/80 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-blue-800 text-white flex items-center justify-center shrink-0">
                  <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-base font-bold text-black dark:text-white truncate">
                    Hasil Tes &amp; Jawaban — {viewScoreParticipant?.namaLengkap}
                  </DialogTitle>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    NIK: {viewScoreParticipant?.nik} &bull; Dikirim{" "}
                    {formatDateTime(viewScoreParticipant?.submittedAt ?? null)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setViewScoreParticipant(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewScoreParticipant && (
              <div className="flex-1 overflow-hidden flex flex-col p-6 gap-5">
                {/* Card Informasi Penting di Atas */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 shrink-0">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-blue-200 bg-white dark:border-blue-900 dark:bg-slate-900 p-3.5 text-center shadow-2xs">
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 block">
                        Nilai Akhir
                      </span>
                      <strong className="text-3xl font-bold text-blue-800 dark:text-blue-300 tabular-nums">
                        {viewScoreParticipant.nilaiAkhir}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30 p-3.5 text-center">
                      <span className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 block">
                        Jawaban Benar
                      </span>
                      <strong className="text-3xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {viewScoreParticipant.benar}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30 p-3.5 text-center">
                      <span className="text-[11.5px] font-medium text-rose-700 dark:text-rose-400 block">
                        Jawaban Salah
                      </span>
                      <strong className="text-3xl font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                        {viewScoreParticipant.salah}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-3.5 text-center">
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 block">
                        Tidak Dijawab
                      </span>
                      <strong className="text-3xl font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                        {viewScoreParticipant.tidakDijawab}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800">
                    <span>
                      Kode SIAPkerja:{" "}
                      <strong className="text-black dark:text-white">
                        {viewScoreParticipant.kodePendaftaranSiapKerja}
                      </strong>
                    </span>
                    <span>
                      No. WhatsApp:{" "}
                      <strong className="text-black dark:text-white">
                        {viewScoreParticipant.nomorWhatsapp}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      Menempuh Pendidikan:
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          viewScoreParticipant.menempuhPendidikan
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {viewScoreParticipant.menempuhPendidikan
                          ? "Iya"
                          : "Tidak"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Daftar Soal yang Dijawab Beserta Pilihannya */}
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-bold text-black dark:text-white">
                      Rincian Soal &amp; Pilihan Peserta (
                      {viewScoreParticipant.jawabanJson.length} Soal)
                    </h3>
                  </div>

                  <div className="flex-1 overflow-y-scroll pr-2 space-y-3 [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-track]:bg-slate-200 dark:[&::-webkit-scrollbar-track]:bg-slate-800 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400 dark:[&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full">
                    {viewScoreParticipant.jawabanJson.map((item) => {
                      const matchedQ =
                        questions.find(
                          (q) => q.nomor === item.no || q.nomor === item.idSoal
                        ) ?? null;
                      const isUnanswered = item.jawaban === null;

                      return (
                        <div
                          key={item.no}
                          className={`rounded-xl border p-4 text-xs space-y-2.5 ${
                            item.benar
                              ? "border-emerald-200 bg-emerald-50/35 dark:border-emerald-900/70 dark:bg-emerald-950/15"
                              : isUnanswered
                                ? "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900"
                                : "border-rose-200 bg-rose-50/35 dark:border-rose-900/70 dark:bg-rose-950/15"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-md bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-xs font-bold shrink-0">
                                {item.no}
                              </span>
                              <p className="font-semibold text-[13px] text-black dark:text-white leading-relaxed">
                                {matchedQ
                                  ? matchedQ.pertanyaan
                                  : `Soal Nomor ${item.no}`}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                                item.benar
                                  ? "bg-emerald-100 text-emerald-800"
                                  : isUnanswered
                                    ? "bg-slate-200 text-slate-700"
                                    : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {item.benar ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {item.benar
                                  ? `Benar (+${item.poin})`
                                  : isUnanswered
                                    ? "Kosong (0)"
                                    : "Salah (0)"}
                              </span>
                            </span>
                          </div>

                          {matchedQ ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {(
                                [
                                  ["A", matchedQ.opsiA],
                                  ["B", matchedQ.opsiB],
                                  ["C", matchedQ.opsiC],
                                  ["D", matchedQ.opsiD],
                                ] as const
                              ).map(([optKey, optText]) => {
                                const isChosen = item.jawaban === optKey;
                                const isKey = matchedQ.kunciJawaban === optKey;
                                return (
                                  <div
                                    key={optKey}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                                      isChosen && isKey
                                        ? "border-emerald-400 bg-emerald-100/70 text-emerald-950 font-semibold"
                                        : isChosen && !isKey
                                          ? "border-rose-400 bg-rose-100/70 text-rose-950 font-semibold"
                                          : isKey
                                            ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                            : "border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-bold shrink-0">
                                        {optKey}.
                                      </span>
                                      <span className="truncate">{optText}</span>
                                    </div>
                                    {isChosen && (
                                      <span className="text-[10px] font-bold uppercase shrink-0">
                                        Dipilih
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-slate-600 dark:text-slate-400">
                              Pilihan Peserta:{" "}
                              <strong className="text-black dark:text-white">
                                {item.jawaban ?? "Tidak dijawab"}
                              </strong>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-3.5 flex justify-end bg-slate-50/70 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={() => setViewScoreParticipant(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
      {/* Modal Konfirmasi Hapus Soal (Soft Delete) */}
      <Dialog
        open={deleteQuestionIndex !== null}
        onClose={() => setDeleteQuestionIndex(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-700 text-white shrink-0">
                  <IconTrashFill className="h-4 w-4" />
                </div>
                <DialogTitle className="text-lg font-bold text-black dark:text-white">
                  Hapus Soal Nomor{" "}
                  {deleteQuestionIndex !== null
                    ? questions[deleteQuestionIndex]?.nomor
                    : ""}
                  ?
                </DialogTitle>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setDeleteQuestionIndex(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {deleteQuestionIndex !== null && questions[deleteQuestionIndex] && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 line-clamp-3">
                Apakah Anda yakin ingin menghapus soal:{" "}
                <strong className="text-black dark:text-white">
                  &ldquo;{questions[deleteQuestionIndex].pertanyaan}&rdquo;
                </strong>
                ?
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteQuestionIndex(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteQuestionIndex !== null) {
                    handleSoftDeleteQuestion(deleteQuestionIndex);
                    setDeleteQuestionIndex(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                <IconTrashFill className="h-3.5 w-3.5" />
                <span>Ya, Hapus</span>
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      {/* Modal Konfirmasi Perubahan Belum Tersimpan */}
      <Dialog
        open={Boolean(pendingHref)}
        onClose={() => !savingBeforeLeave && setPendingHref(null)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <DialogTitle className="text-lg font-bold text-black dark:text-white">
                Perubahan Belum Disimpan
              </DialogTitle>
              <button
                type="button"
                aria-label="Tutup"
                disabled={savingBeforeLeave}
                onClick={() => setPendingHref(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Anda memiliki perubahan yang belum disimpan pada{" "}
              <strong className="text-black dark:text-white">
                {isScheduleDirty && isQuestionsDirty
                  ? "Jadwal & Bank Soal"
                  : isScheduleDirty
                    ? "Jadwal & Waktu Pengerjaan"
                    : "Bank Soal"}
              </strong>
              . Apakah Anda ingin menyimpan perubahan sebelum pindah ke halaman
              lain?
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={savingBeforeLeave}
                onClick={handleDiscardAndLeave}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white cursor-pointer"
              >
                Tidak Simpan Perubahan
              </button>
              <button
                type="button"
                disabled={savingBeforeLeave}
                onClick={handleSaveAndLeave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {savingBeforeLeave ? "Menyimpan..." : "Simpan Perubahan"}
                </span>
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </div>
  );
}
