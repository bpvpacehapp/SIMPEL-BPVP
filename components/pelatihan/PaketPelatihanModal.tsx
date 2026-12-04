"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { useToast } from "@/components/providers/ToastProvider";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import { toRoman } from "@/lib/training-schedule";
import {
  IconCloseFill,
  IconCheckCircleFill,
  IconPlusFill,
  IconEditFill,
} from "@/components/icons/FilledIcons";

export interface PaketPelatihanRecord {
  id: string;
  jenisPelatihanId: string;
  jenisPelatihan: {
    id: string;
    jenisPelatihan: string;
  };
  tahun: number;
  batch: number;
  tglMulaiPendaftaran: string;
  tglAkhirPendaftaran: string;
  jenisTes: string;
  tesSekaligus: boolean;
  tglMulaiTesTulis: string | null;
  tglAkhirTesTulis: string | null;
  tglMulaiTesWawancara: string | null;
  tglAkhirTesWawancara: string | null;
  tglPengumuman: string;
  tglMulaiDaftarUlang: string;
  tglAkhirDaftarUlang: string;
  tglMulaiPelatihan: string;
  jamPelatihanPerHari: number;
  sabtuMasuk: boolean;
  membutuhkanAssesment: boolean;
  assesmentWajib: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    programs: number;
  };
}

interface PaketPelatihanModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingData: PaketPelatihanRecord | null;
  jenisOptions: SelectOption[];
}

function toDateInput(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
  } catch {
    return "";
  }
}

export function PaketPelatihanModal({
  open,
  onClose,
  onSuccess,
  editingData,
  jenisOptions,
}: PaketPelatihanModalProps) {
  const { showToast } = useToast();
  const isEdit = Boolean(editingData);

  const currentYear = new Date().getFullYear();

  // Form State
  const [jenisPelatihanId, setJenisPelatihanId] = useState("");
  const [tahun, setTahun] = useState<number>(currentYear);
  const [batch, setBatch] = useState<number>(1);

  // Pendaftaran
  const [tglMulaiPendaftaran, setTglMulaiPendaftaran] = useState("");
  const [tglAkhirPendaftaran, setTglAkhirPendaftaran] = useState("");

  // 2 Checkbox Jadwal Seleksi / Tes (Tulis dan Wawancara selalu terpisah)
  const [hasTulis, setHasTulis] = useState(true);
  const [hasWawancara, setHasWawancara] = useState(true);

  // Tanggal Tes
  const [tglMulaiTesTulis, setTglMulaiTesTulis] = useState("");
  const [tglAkhirTesTulis, setTglAkhirTesTulis] = useState("");
  const [tglMulaiTesWawancara, setTglMulaiTesWawancara] = useState("");
  const [tglAkhirTesWawancara, setTglAkhirTesWawancara] = useState("");

  // Pengumuman
  const [tglPengumuman, setTglPengumuman] = useState("");

  // Daftar Ulang
  const [tglMulaiDaftarUlang, setTglMulaiDaftarUlang] = useState("");
  const [tglAkhirDaftarUlang, setTglAkhirDaftarUlang] = useState("");

  // Pelatihan
  const [tglMulaiPelatihan, setTglMulaiPelatihan] = useState("");
  const [jamPelatihanPerHari, setJamPelatihanPerHari] = useState<number>(8);
  const [sabtuMasuk, setSabtuMasuk] = useState(false);
  const [membutuhkanAssesment, setMembutuhkanAssesment] = useState(false);
  const [assesmentWajib, setAssesmentWajib] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Opsi Tahun (Hanya Tahun, tanpa hari/bulan & tanpa arrow stepper)
  const tahunOptions = useMemo<SelectOption[]>(() => {
    const years = new Set<number>();
    for (let y = currentYear - 3; y <= currentYear + 5; y++) {
      years.add(y);
    }
    if (editingData?.tahun) {
      years.add(editingData.tahun);
    }
    return Array.from(years)
      .sort((a, b) => a - b)
      .map((y) => ({ value: String(y), label: String(y) }));
  }, [currentYear, editingData?.tahun]);

  // Reset or Populate form on open
  useEffect(() => {
    if (!open) return;

    setErrorMsg("");
    setFieldErrors({});
    if (editingData) {
      setJenisPelatihanId(editingData.jenisPelatihanId);
      setTahun(editingData.tahun || currentYear);
      setBatch(editingData.batch);
      setTglMulaiPendaftaran(toDateInput(editingData.tglMulaiPendaftaran));
      setTglAkhirPendaftaran(toDateInput(editingData.tglAkhirPendaftaran));

      const jt = editingData.jenisTes;
      if (jt === "TULIS") {
        setHasTulis(true);
        setHasWawancara(false);
      } else if (jt === "WAWANCARA") {
        setHasTulis(false);
        setHasWawancara(true);
      } else {
        setHasTulis(true);
        setHasWawancara(true);
      }

      setTglMulaiTesTulis(toDateInput(editingData.tglMulaiTesTulis));
      setTglAkhirTesTulis(toDateInput(editingData.tglAkhirTesTulis));
      setTglMulaiTesWawancara(toDateInput(editingData.tglMulaiTesWawancara));
      setTglAkhirTesWawancara(toDateInput(editingData.tglAkhirTesWawancara));

      setTglPengumuman(toDateInput(editingData.tglPengumuman));
      setTglMulaiDaftarUlang(toDateInput(editingData.tglMulaiDaftarUlang));
      setTglAkhirDaftarUlang(toDateInput(editingData.tglAkhirDaftarUlang));
      setTglMulaiPelatihan(toDateInput(editingData.tglMulaiPelatihan));
      setJamPelatihanPerHari(editingData.jamPelatihanPerHari || 8);
      setSabtuMasuk(Boolean(editingData.sabtuMasuk));
      setMembutuhkanAssesment(Boolean(editingData.membutuhkanAssesment));
      setAssesmentWajib(
        Boolean(editingData.membutuhkanAssesment) &&
          Boolean(editingData.assesmentWajib)
      );
    } else {
      setJenisPelatihanId("");
      setTahun(currentYear);
      setBatch(1);
      setTglMulaiPendaftaran("");
      setTglAkhirPendaftaran("");
      setHasTulis(true);
      setHasWawancara(true);
      setTglMulaiTesTulis("");
      setTglAkhirTesTulis("");
      setTglMulaiTesWawancara("");
      setTglAkhirTesWawancara("");
      setTglPengumuman("");
      setTglMulaiDaftarUlang("");
      setTglAkhirDaftarUlang("");
      setTglMulaiPelatihan("");
      setJamPelatihanPerHari(8);
      setSabtuMasuk(false);
      setMembutuhkanAssesment(false);
      setAssesmentWajib(false);
    }
  }, [open, editingData, currentYear]);

  // Auto-fetch next batch if adding and jenisPelatihanId / tahun changes
  useEffect(() => {
    if (!open || isEdit || !jenisPelatihanId) return;

    let ignore = false;
    async function fetchNextBatch() {
      try {
        const res = await fetch(
          `/api/pelatihan/paket-pelatihan/next-batch?jenisPelatihanId=${jenisPelatihanId}&tahun=${tahun}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!ignore && json.success && typeof json.nextBatch === "number") {
          setBatch(json.nextBatch);
        }
      } catch {
        // Fallback default
      }
    }

    void fetchNextBatch();
    return () => {
      ignore = true;
    };
  }, [open, isEdit, jenisPelatihanId, tahun]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const errors: Record<string, string> = {};

    if (!jenisPelatihanId) {
      errors.jenisPelatihanId = "Jenis Pelatihan wajib dipilih.";
    }
    if (!tahun) {
      errors.tahun = "Tahun wajib dipilih.";
    }

    if (!tglMulaiPendaftaran) {
      errors.tglMulaiPendaftaran = "Mulai Pendaftaran wajib diisi.";
    }
    if (!tglAkhirPendaftaran) {
      errors.tglAkhirPendaftaran = "Akhir Pendaftaran wajib diisi.";
    } else if (tglMulaiPendaftaran && tglMulaiPendaftaran > tglAkhirPendaftaran) {
      errors.tglAkhirPendaftaran = "Akhir Pendaftaran tidak boleh sebelum Mulai.";
    }

    if (!hasTulis && !hasWawancara) {
      errors.jenisTes = "Pilih minimal satu jenis tes (Tes Tulis atau Wawancara).";
    } else {
      if (hasTulis) {
        if (!tglMulaiTesTulis) {
          errors.tglMulaiTesTulis = "Mulai Tes Tulis wajib diisi.";
        }
        if (!tglAkhirTesTulis) {
          errors.tglAkhirTesTulis = "Akhir Tes Tulis wajib diisi.";
        } else if (tglMulaiTesTulis && tglMulaiTesTulis > tglAkhirTesTulis) {
          errors.tglAkhirTesTulis = "Akhir Tes Tulis tidak boleh sebelum Mulai.";
        }
      }
      if (hasWawancara) {
        if (!tglMulaiTesWawancara) {
          errors.tglMulaiTesWawancara = "Mulai Wawancara wajib diisi.";
        }
        if (!tglAkhirTesWawancara) {
          errors.tglAkhirTesWawancara = "Akhir Wawancara wajib diisi.";
        } else if (
          tglMulaiTesWawancara &&
          tglMulaiTesWawancara > tglAkhirTesWawancara
        ) {
          errors.tglAkhirTesWawancara = "Akhir Wawancara tidak boleh sebelum Mulai.";
        }
      }
    }

    if (!tglPengumuman) {
      errors.tglPengumuman = "Tanggal Pengumuman wajib diisi.";
    }

    if (!tglMulaiDaftarUlang) {
      errors.tglMulaiDaftarUlang = "Mulai Daftar Ulang wajib diisi.";
    }
    if (!tglAkhirDaftarUlang) {
      errors.tglAkhirDaftarUlang = "Akhir Daftar Ulang wajib diisi.";
    } else if (tglMulaiDaftarUlang && tglMulaiDaftarUlang > tglAkhirDaftarUlang) {
      errors.tglAkhirDaftarUlang = "Akhir Daftar Ulang tidak boleh sebelum Mulai.";
    }

    if (!tglMulaiPelatihan) {
      errors.tglMulaiPelatihan = "Mulai Pelatihan wajib diisi.";
    }
    if (!jamPelatihanPerHari || jamPelatihanPerHari < 1) {
      errors.jamPelatihanPerHari = "Jam Pelatihan per Hari minimal 1 JP.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setErrorMsg("Mohon lengkapi seluruh kolom yang wajib diisi.");
      return;
    }

    let computedJenisTes = "TERPISAH";
    if (hasTulis && !hasWawancara) {
      computedJenisTes = "TULIS";
    } else if (!hasTulis && hasWawancara) {
      computedJenisTes = "WAWANCARA";
    }

    setSubmitting(true);
    try {
      const payload = {
        jenisPelatihanId,
        tahun: Number(tahun),
        tglMulaiPendaftaran,
        tglAkhirPendaftaran,
        jenisTes: computedJenisTes,
        tesSekaligus: false,
        tglMulaiTesTulis: hasTulis ? tglMulaiTesTulis : null,
        tglAkhirTesTulis: hasTulis ? tglAkhirTesTulis : null,
        tglMulaiTesWawancara: hasWawancara ? tglMulaiTesWawancara : null,
        tglAkhirTesWawancara: hasWawancara ? tglAkhirTesWawancara : null,
        tglPengumuman,
        tglMulaiDaftarUlang,
        tglAkhirDaftarUlang,
        tglMulaiPelatihan,
        jamPelatihanPerHari: Number(jamPelatihanPerHari),
        sabtuMasuk,
        membutuhkanAssesment,
        assesmentWajib: membutuhkanAssesment ? assesmentWajib : false,
      };

      const url = isEdit
        ? `/api/pelatihan/paket-pelatihan/${editingData!.id}`
        : `/api/pelatihan/paket-pelatihan`;
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(json?.message || "Gagal menyimpan Paket Pelatihan.");
      }

      showToast({
        type: "success",
        title: isEdit ? "Paket Pelatihan Diperbarui" : "Paket Pelatihan Ditambahkan",
        message: json.message || "Data paket pelatihan berhasil disimpan.",
      });

      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(
        toUserFriendlyMessage(err, "Terjadi kendala saat menyimpan data.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getInputClass = (field: string) =>
    `w-full rounded-md border bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-black dark:text-white focus:outline-hidden focus:ring-2 transition-colors ${
      fieldErrors[field]
        ? "border-rose-500 dark:border-rose-500 focus:ring-rose-500/40"
        : "border-slate-300 dark:border-slate-700 focus:ring-blue-500"
    }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px] overflow-y-auto"
    >
      <div className="relative w-[96vw] max-w-[1540px] rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-800 text-white dark:bg-blue-600 shadow-xs">
              {isEdit ? (
                <IconEditFill className="h-5 w-5" />
              ) : (
                <IconPlusFill className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-black dark:text-white">
                {isEdit ? "Ubah Paket Pelatihan" : "Tambah Paket Pelatihan"}
              </h3>
              <p className="text-xs text-black/65 dark:text-slate-400">
                Lengkapi rincian jenis pelatihan, tahun, batch, dan jadwal pelaksanaan.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup modal"
            onClick={onClose}
            className="rounded-lg p-2 text-black/50 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <IconCloseFill className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body - Grid 2x3 (2 Baris x 3 Kolom) */}
        <form noValidate onSubmit={handleSubmit}>
          <div className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            {errorMsg && (
              <div className="rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
              {/* 1. Klasifikasi Paket & Batch */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                    1. Klasifikasi Paket & Batch
                  </h4>

                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Jenis Pelatihan <span className="text-rose-500">*</span>
                    </label>
                    <div
                      className={
                        fieldErrors.jenisPelatihanId
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={jenisPelatihanId}
                        onChange={(val) => {
                          setJenisPelatihanId(val);
                          clearFieldError("jenisPelatihanId");
                        }}
                        options={jenisOptions}
                        placeholder="Pilih Jenis Pelatihan"
                        searchPlaceholder="Cari jenis pelatihan..."
                        searchable
                        clearable={false}
                        showResetOption={false}
                        size="md"
                      />
                    </div>
                    {fieldErrors.jenisPelatihanId && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.jenisPelatihanId}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                        Tahun <span className="text-rose-500">*</span>
                      </label>
                      <SearchableSelect
                        value={String(tahun)}
                        onChange={(val) => {
                          setTahun(Number(val) || currentYear);
                          clearFieldError("tahun");
                        }}
                        options={tahunOptions}
                        placeholder="Tahun"
                        searchable={false}
                        clearable={false}
                        showResetOption={false}
                        size="md"
                      />
                      {fieldErrors.tahun && (
                        <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                          {fieldErrors.tahun}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                        Batch (Otomatis)
                      </label>
                      <input
                        type="text"
                        value={jenisPelatihanId || isEdit ? toRoman(batch) : "-"}
                        readOnly
                        disabled
                        className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-black/70 dark:text-slate-300 cursor-not-allowed select-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Periode Pendaftaran */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  2. Periode Pendaftaran
                </h4>
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Mulai Pendaftaran <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={tglMulaiPendaftaran}
                      onChange={(e) => {
                        setTglMulaiPendaftaran(e.target.value);
                        clearFieldError("tglMulaiPendaftaran");
                      }}
                      className={getInputClass("tglMulaiPendaftaran")}
                    />
                    {fieldErrors.tglMulaiPendaftaran && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tglMulaiPendaftaran}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Akhir Pendaftaran <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={tglAkhirPendaftaran}
                      onChange={(e) => {
                        setTglAkhirPendaftaran(e.target.value);
                        clearFieldError("tglAkhirPendaftaran");
                      }}
                      className={getInputClass("tglAkhirPendaftaran")}
                    />
                    {fieldErrors.tglAkhirPendaftaran && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tglAkhirPendaftaran}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Jadwal Seleksi / Tes (2 Checkbox: Tulis & Wawancara) */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  3. Jadwal Seleksi / Tes
                </h4>

                {/* 2 Checkbox Pilihan Tes */}
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="inline-flex items-center justify-center gap-2 cursor-pointer px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={hasTulis}
                      onChange={(e) => {
                        setHasTulis(e.target.checked);
                        clearFieldError("jenisTes");
                      }}
                      className="rounded-xs border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 shrink-0 cursor-pointer"
                    />
                    <span className="text-[13px] font-semibold text-black dark:text-slate-200">
                      Tes Tulis
                    </span>
                  </label>

                  <label className="inline-flex items-center justify-center gap-2 cursor-pointer px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={hasWawancara}
                      onChange={(e) => {
                        setHasWawancara(e.target.checked);
                        clearFieldError("jenisTes");
                      }}
                      className="rounded-xs border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 shrink-0 cursor-pointer"
                    />
                    <span className="text-[13px] font-semibold text-black dark:text-slate-200">
                      Tes Wawancara
                    </span>
                  </label>
                </div>

                {fieldErrors.jenisTes && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.jenisTes}
                  </p>
                )}

                {/* Form Tanggal Muncul Sesuai Checkbox */}
                {!hasTulis && !hasWawancara ? (
                  <p className="text-xs text-black/55 dark:text-slate-400 italic py-4">
                    Centang minimal satu jenis tes di atas.
                  </p>
                ) : (
                  <div className="space-y-3 pt-0.5">
                    {hasTulis && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-black/80 dark:text-slate-300 mb-1">
                            Mulai Tulis <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={tglMulaiTesTulis}
                            onChange={(e) => {
                              setTglMulaiTesTulis(e.target.value);
                              clearFieldError("tglMulaiTesTulis");
                            }}
                            className={getInputClass("tglMulaiTesTulis")}
                          />
                          {fieldErrors.tglMulaiTesTulis && (
                            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                              {fieldErrors.tglMulaiTesTulis}
                            </p>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-black/80 dark:text-slate-300 mb-1">
                            Akhir Tulis <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={tglAkhirTesTulis}
                            onChange={(e) => {
                              setTglAkhirTesTulis(e.target.value);
                              clearFieldError("tglAkhirTesTulis");
                            }}
                            className={getInputClass("tglAkhirTesTulis")}
                          />
                          {fieldErrors.tglAkhirTesTulis && (
                            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                              {fieldErrors.tglAkhirTesTulis}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {hasWawancara && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-black/80 dark:text-slate-300 mb-1">
                            Mulai Wawancara <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={tglMulaiTesWawancara}
                            onChange={(e) => {
                              setTglMulaiTesWawancara(e.target.value);
                              clearFieldError("tglMulaiTesWawancara");
                            }}
                            className={getInputClass("tglMulaiTesWawancara")}
                          />
                          {fieldErrors.tglMulaiTesWawancara && (
                            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                              {fieldErrors.tglMulaiTesWawancara}
                            </p>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-black/80 dark:text-slate-300 mb-1">
                            Akhir Wawancara <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="date"
                            value={tglAkhirTesWawancara}
                            onChange={(e) => {
                              setTglAkhirTesWawancara(e.target.value);
                              clearFieldError("tglAkhirTesWawancara");
                            }}
                            className={getInputClass("tglAkhirTesWawancara")}
                          />
                          {fieldErrors.tglAkhirTesWawancara && (
                            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                              {fieldErrors.tglAkhirTesWawancara}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Pengumuman */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  4. Pengumuman
                </h4>
                <div>
                  <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                    Tanggal Pengumuman <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={tglPengumuman}
                    onChange={(e) => {
                      setTglPengumuman(e.target.value);
                      clearFieldError("tglPengumuman");
                    }}
                    className={getInputClass("tglPengumuman")}
                  />
                  {fieldErrors.tglPengumuman && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {fieldErrors.tglPengumuman}
                    </p>
                  )}
                </div>
              </div>

              {/* 5. Daftar Ulang */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  5. Daftar Ulang
                </h4>
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Mulai Daftar Ulang <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={tglMulaiDaftarUlang}
                      onChange={(e) => {
                        setTglMulaiDaftarUlang(e.target.value);
                        clearFieldError("tglMulaiDaftarUlang");
                      }}
                      className={getInputClass("tglMulaiDaftarUlang")}
                    />
                    {fieldErrors.tglMulaiDaftarUlang && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tglMulaiDaftarUlang}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Akhir Daftar Ulang <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={tglAkhirDaftarUlang}
                      onChange={(e) => {
                        setTglAkhirDaftarUlang(e.target.value);
                        clearFieldError("tglAkhirDaftarUlang");
                      }}
                      className={getInputClass("tglAkhirDaftarUlang")}
                    />
                    {fieldErrors.tglAkhirDaftarUlang && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tglAkhirDaftarUlang}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 6. Pelaksanaan Pelatihan */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  6. Pelaksanaan Pelatihan
                </h4>
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Mulai Pelatihan <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={tglMulaiPelatihan}
                      onChange={(e) => {
                        setTglMulaiPelatihan(e.target.value);
                        clearFieldError("tglMulaiPelatihan");
                      }}
                      className={getInputClass("tglMulaiPelatihan")}
                    />
                    {fieldErrors.tglMulaiPelatihan && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tglMulaiPelatihan}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-start">
                    <div>
                      <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                        JP / Hari <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={jamPelatihanPerHari || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, "");
                            setJamPelatihanPerHari(
                              val ? Math.max(1, parseInt(val, 10)) : 0
                            );
                            clearFieldError("jamPelatihanPerHari");
                          }}
                          className={`${getInputClass("jamPelatihanPerHari")} pr-10`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-black/50 dark:text-slate-400 pointer-events-none">
                          JP
                        </span>
                      </div>
                      {fieldErrors.jamPelatihanPerHari && (
                        <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                          {fieldErrors.jamPelatihanPerHari}
                        </p>
                      )}
                    </div>

                    <div className="pt-[26px]">
                      <label className="inline-flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-900 px-3 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 w-full h-[42px]">
                        <input
                          type="checkbox"
                          checked={sabtuMasuk}
                          onChange={(e) => setSabtuMasuk(e.target.checked)}
                          className="rounded-xs border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                        />
                        <span className="text-[13px] font-semibold text-black dark:text-slate-200 truncate">
                          Sabtu Masuk
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Pengaturan Assesment */}
                  <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-black dark:text-slate-300 mb-1.5">
                        Membutuhkan Assesment
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label
                          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[13px] font-semibold cursor-pointer transition-colors ${
                            !membutuhkanAssesment
                              ? "border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                              : "border-slate-300 bg-white text-black dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          <input
                            type="radio"
                            name="membutuhkanAssesment"
                            checked={!membutuhkanAssesment}
                            onChange={() => {
                              setMembutuhkanAssesment(false);
                              setAssesmentWajib(false);
                            }}
                            className="h-4 w-4 accent-blue-700 cursor-pointer"
                          />
                          <span>Tidak</span>
                        </label>
                        <label
                          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[13px] font-semibold cursor-pointer transition-colors ${
                            membutuhkanAssesment
                              ? "border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                              : "border-slate-300 bg-white text-black dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          <input
                            type="radio"
                            name="membutuhkanAssesment"
                            checked={membutuhkanAssesment}
                            onChange={() => setMembutuhkanAssesment(true)}
                            className="h-4 w-4 accent-blue-700 cursor-pointer"
                          />
                          <span>Iya</span>
                        </label>
                      </div>
                    </div>

                    {membutuhkanAssesment && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                        <label className="block text-xs font-semibold text-black dark:text-slate-200 mb-1.5">
                          Sifat Upload File Assesment (PDF)
                        </label>
                        <div className="grid grid-cols-2 gap-2.5">
                          <label
                            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[13px] font-semibold cursor-pointer transition-colors ${
                              assesmentWajib
                                ? "border-blue-600 bg-white text-blue-800 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                                : "border-slate-300 bg-white/80 text-black dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name="assesmentWajib"
                              checked={assesmentWajib}
                              onChange={() => setAssesmentWajib(true)}
                              className="h-4 w-4 accent-blue-700 cursor-pointer"
                            />
                            <span>Diwajibkan</span>
                          </label>
                          <label
                            className={`flex items-center gap-2 rounded-md border px-3 py-2 text-[13px] font-semibold cursor-pointer transition-colors ${
                              !assesmentWajib
                                ? "border-blue-600 bg-white text-blue-800 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                                : "border-slate-300 bg-white/80 text-black dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name="assesmentWajib"
                              checked={!assesmentWajib}
                              onChange={() => setAssesmentWajib(false)}
                              className="h-4 w-4 accent-blue-700 cursor-pointer"
                            />
                            <span>Tidak Diwajibkan</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Modal */}
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 px-5 py-2 text-[13.5px] font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <IconCheckCircleFill className="h-4 w-4" />
              <span>
                {submitting
                  ? "Menyimpan..."
                  : isEdit
                  ? "Simpan Perubahan"
                  : "Tambah Paket"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
