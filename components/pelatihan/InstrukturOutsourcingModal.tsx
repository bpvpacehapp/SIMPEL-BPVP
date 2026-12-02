"use client";

import { useEffect, useState } from "react";
import {
  SearchableSelect,
  type SelectOption,
} from "@/components/ui/SearchableSelect";
import { useToast } from "@/components/providers/ToastProvider";
import {
  safeParseJson,
  toExternalApiFriendlyMessage,
  toUserFriendlyMessage,
} from "@/lib/error-messages";
import {
  IconCheckCircleFill,
  IconCloseFill,
  IconEditFill,
  IconPlusFill,
  IconRefreshFill,
  IconTrashFill,
  IconUserCircleFill,
} from "@/components/icons/FilledIcons";

export interface InstrukturOutsourcingRecord {
  id: string;
  fotoProfil: string | null;
  namaLengkap: string;
  nik: string;
  jenisKelamin: string;
  tanggalLahir: string;
  tempatLahir: string;
  agama: string;
  statusPerkawinan: string;
  pendidikanTerakhir: string;
  noHp: string;
  email: string;
  asalInstansi: string;
  alamatInstansi: string;
  provinsiId: string;
  provinsiNama: string;
  kabupatenId: string;
  kabupatenNama: string;
  kecamatanId: string;
  kecamatanNama: string;
  desaId: string;
  desaNama: string;
  alamatDetail: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface WilayahItem {
  id: string;
  kode: string;
  label: string;
  parentId: string | null;
  urutan: number;
}

interface InstrukturOutsourcingModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  editingData: InstrukturOutsourcingRecord | null;
  canEdit?: boolean;
  initialMode?: "add" | "detail";
}

const JENIS_KELAMIN_OPTIONS: SelectOption[] = [
  { value: "LAKI_LAKI", label: "Laki-laki" },
  { value: "PEREMPUAN", label: "Perempuan" },
];

const AGAMA_OPTIONS: SelectOption[] = [
  { value: "Islam", label: "Islam" },
  { value: "Kristen Protestan", label: "Kristen Protestan" },
  { value: "Katolik", label: "Katolik" },
  { value: "Hindu", label: "Hindu" },
  { value: "Buddha", label: "Buddha" },
  { value: "Konghucu", label: "Konghucu" },
];

const STATUS_PERKAWINAN_OPTIONS: SelectOption[] = [
  { value: "Belum Kawin", label: "Belum Kawin" },
  { value: "Kawin", label: "Kawin" },
  { value: "Cerai Hidup", label: "Cerai Hidup" },
  { value: "Cerai Mati", label: "Cerai Mati" },
];

const PENDIDIKAN_OPTIONS: SelectOption[] = [
  { value: "SD/Sederajat", label: "SD/Sederajat" },
  { value: "SMP/Sederajat", label: "SMP/Sederajat" },
  { value: "SMA/SMK/Sederajat", label: "SMA/SMK/Sederajat" },
  { value: "D1", label: "D1" },
  { value: "D2", label: "D2" },
  { value: "D3", label: "D3" },
  { value: "D4/S1", label: "D4/S1" },
  { value: "S2", label: "S2" },
  { value: "S3", label: "S3" },
];

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
  } catch {
    return "";
  }
}

/**
 * Kompresi foto profil ringan di sisi klien (maksimal 640px, kualitas 0.85, output WebP/JPEG)
 * agar ukuran file kecil namun ketajaman dan kualitas gambar tetap terjaga.
 */
async function compressProfileImage(file: File): Promise<{
  dataUrl: string;
  compressedKb: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File bukan gambar yang valid."));
      img.onload = () => {
        const MAX_DIM = 640;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser tidak mendukung kompresi gambar."));
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);

        let out = canvas.toDataURL("image/webp", 0.85);
        if (!out.startsWith("data:image/webp")) {
          out = canvas.toDataURL("image/jpeg", 0.86);
        }
        const approxBytes = Math.round((out.length * 3) / 4);
        resolve({
          dataUrl: out,
          compressedKb: Math.max(1, Math.round(approxBytes / 1024)),
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function InstrukturOutsourcingModal({
  open,
  onClose,
  onSuccess,
  editingData,
  canEdit = true,
  initialMode = "detail",
}: InstrukturOutsourcingModalProps) {
  const { showToast } = useToast();
  const isEdit = Boolean(editingData);
  const [viewOnly, setViewOnly] = useState(false);

  // Card 1: Data Identitas Instruktur
  const [fotoProfil, setFotoProfil] = useState<string | null>(null);
  const [fotoInfo, setFotoInfo] = useState<string>("");
  const [compressingFoto, setCompressingFoto] = useState(false);
  const [previewPhotoOpen, setPreviewPhotoOpen] = useState(false);

  const [namaLengkap, setNamaLengkap] = useState("");
  const [nik, setNik] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState("");
  const [tanggalLahir, setTanggalLahir] = useState("");
  const [tempatLahir, setTempatLahir] = useState("");
  const [agama, setAgama] = useState("");
  const [statusPerkawinan, setStatusPerkawinan] = useState("");
  const [pendidikanTerakhir, setPendidikanTerakhir] = useState("");
  const [noHp, setNoHp] = useState("");
  const [email, setEmail] = useState("");
  const [asalInstansi, setAsalInstansi] = useState("");
  const [alamatInstansi, setAlamatInstansi] = useState("");

  // Card 2: Alamat Domisili (SIMPEG Wilayah)
  const [provinsiId, setProvinsiId] = useState("");
  const [provinsiNama, setProvinsiNama] = useState("");
  const [kabupatenId, setKabupatenId] = useState("");
  const [kabupatenNama, setKabupatenNama] = useState("");
  const [kecamatanId, setKecamatanId] = useState("");
  const [kecamatanNama, setKecamatanNama] = useState("");
  const [desaId, setDesaId] = useState("");
  const [desaNama, setDesaNama] = useState("");
  const [alamatDetail, setAlamatDetail] = useState("");

  // Opsi Wilayah
  const [provinsiList, setProvinsiList] = useState<SelectOption[]>([]);
  const [kabupatenList, setKabupatenList] = useState<SelectOption[]>([]);
  const [kecamatanList, setKecamatanList] = useState<SelectOption[]>([]);
  const [desaList, setDesaList] = useState<SelectOption[]>([]);

  const [loadingProv, setLoadingProv] = useState(false);
  const [loadingKab, setLoadingKab] = useState(false);
  const [loadingKec, setLoadingKec] = useState(false);
  const [loadingDesa, setLoadingDesa] = useState(false);
  const [wilayahError, setWilayahError] = useState("");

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

  async function fetchWilayah(
    kategori: "PROVINSI" | "KABUPATEN_KOTA" | "KECAMATAN" | "DESA_KELURAHAN",
    parentId?: string
  ): Promise<SelectOption[]> {
    const qs = new URLSearchParams({ kategori });
    if (parentId) qs.set("parentId", parentId);

    const res = await fetch(`/api/wilayah?${qs.toString()}`, {
      cache: "no-store",
    });
    const json = await safeParseJson<{
      success?: boolean;
      message?: string;
      data?: WilayahItem[];
    }>(res);

    if (!res.ok || !json?.success || !Array.isArray(json.data)) {
      throw new Error(
        json?.message ||
          "Saat ini tidak dapat mengambil data wilayah dari layanan SIMPEG."
      );
    }

    return json.data.map((w) => ({
      value: w.id,
      label: w.label,
    }));
  }

  // Load form state & Provinsi saat modal dibuka
  useEffect(() => {
    if (!open) return;

    setErrorMsg("");
    setWilayahError("");
    setFieldErrors({});
    setFotoInfo("");
    setViewOnly(Boolean(editingData && initialMode === "detail"));

    if (editingData) {
      setFotoProfil(editingData.fotoProfil || null);
      setNamaLengkap(editingData.namaLengkap);
      setNik(editingData.nik);
      setJenisKelamin(editingData.jenisKelamin);
      setTanggalLahir(toDateInput(editingData.tanggalLahir));
      setTempatLahir(editingData.tempatLahir);
      setAgama(editingData.agama);
      setStatusPerkawinan(editingData.statusPerkawinan);
      setPendidikanTerakhir(editingData.pendidikanTerakhir);
      setNoHp(editingData.noHp);
      setEmail(editingData.email);
      setAsalInstansi(editingData.asalInstansi || "");
      setAlamatInstansi(editingData.alamatInstansi || "");
      setProvinsiId(editingData.provinsiId);
      setProvinsiNama(editingData.provinsiNama);
      setKabupatenId(editingData.kabupatenId);
      setKabupatenNama(editingData.kabupatenNama);
      setKecamatanId(editingData.kecamatanId);
      setKecamatanNama(editingData.kecamatanNama);
      setDesaId(editingData.desaId);
      setDesaNama(editingData.desaNama);
      setAlamatDetail(editingData.alamatDetail);
    } else {
      setFotoProfil(null);
      setNamaLengkap("");
      setNik("");
      setJenisKelamin("");
      setTanggalLahir("");
      setTempatLahir("");
      setAgama("");
      setStatusPerkawinan("");
      setPendidikanTerakhir("");
      setNoHp("");
      setEmail("");
      setAsalInstansi("");
      setAlamatInstansi("");
      setProvinsiId("");
      setProvinsiNama("");
      setKabupatenId("");
      setKabupatenNama("");
      setKecamatanId("");
      setKecamatanNama("");
      setDesaId("");
      setDesaNama("");
      setAlamatDetail("");
      setKabupatenList([]);
      setKecamatanList([]);
      setDesaList([]);
    }

    let ignore = false;
    async function initWilayah() {
      setLoadingProv(true);
      try {
        const provs = await fetchWilayah("PROVINSI");
        if (!ignore) setProvinsiList(provs);

        if (editingData?.provinsiId) {
          setLoadingKab(true);
          const kabs = await fetchWilayah(
            "KABUPATEN_KOTA",
            editingData.provinsiId
          );
          if (!ignore) setKabupatenList(kabs);
          setLoadingKab(false);
        }
        if (editingData?.kabupatenId) {
          setLoadingKec(true);
          const kecs = await fetchWilayah("KECAMATAN", editingData.kabupatenId);
          if (!ignore) setKecamatanList(kecs);
          setLoadingKec(false);
        }
        if (editingData?.kecamatanId) {
          setLoadingDesa(true);
          const desas = await fetchWilayah(
            "DESA_KELURAHAN",
            editingData.kecamatanId
          );
          if (!ignore) setDesaList(desas);
          setLoadingDesa(false);
        }
      } catch (err) {
        if (!ignore) {
          setWilayahError(
            toExternalApiFriendlyMessage(err, "layanan data wilayah SIMPEG")
          );
        }
      } finally {
        if (!ignore) {
          setLoadingProv(false);
          setLoadingKab(false);
          setLoadingKec(false);
          setLoadingDesa(false);
        }
      }
    }

    void initWilayah();
    return () => {
      ignore = true;
    };
  }, [open, editingData, initialMode]);

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      showToast({
        type: "error",
        title: "Format Foto Tidak Didukung",
        message: "Gunakan foto berformat JPG, PNG, atau WEBP.",
      });
      e.target.value = "";
      return;
    }

    setCompressingFoto(true);
    try {
      const origKb = Math.max(1, Math.round(file.size / 1024));
      const { dataUrl, compressedKb } = await compressProfileImage(file);
      setFotoProfil(dataUrl);
      setFotoInfo(`Terkompresi ringan: ${origKb} KB → ${compressedKb} KB`);
    } catch (err) {
      showToast({
        type: "error",
        title: "Gagal Memproses Foto",
        message: toUserFriendlyMessage(err, "Gagal memproses file foto."),
      });
    } finally {
      setCompressingFoto(false);
      e.target.value = "";
    }
  };

  const handleProvinsiChange = async (val: string) => {
    const found = provinsiList.find((p) => p.value === val);
    setProvinsiId(val);
    setProvinsiNama(found?.label || "");
    clearFieldError("provinsiId");

    // Reset anak wilayah
    setKabupatenId("");
    setKabupatenNama("");
    setKecamatanId("");
    setKecamatanNama("");
    setDesaId("");
    setDesaNama("");
    setKabupatenList([]);
    setKecamatanList([]);
    setDesaList([]);

    if (!val) return;
    setLoadingKab(true);
    setWilayahError("");
    try {
      const kabs = await fetchWilayah("KABUPATEN_KOTA", val);
      setKabupatenList(kabs);
    } catch (err) {
      setWilayahError(
        toExternalApiFriendlyMessage(err, "layanan data wilayah SIMPEG")
      );
    } finally {
      setLoadingKab(false);
    }
  };

  const handleKabupatenChange = async (val: string) => {
    const found = kabupatenList.find((k) => k.value === val);
    setKabupatenId(val);
    setKabupatenNama(found?.label || "");
    clearFieldError("kabupatenId");

    setKecamatanId("");
    setKecamatanNama("");
    setDesaId("");
    setDesaNama("");
    setKecamatanList([]);
    setDesaList([]);

    if (!val) return;
    setLoadingKec(true);
    setWilayahError("");
    try {
      const kecs = await fetchWilayah("KECAMATAN", val);
      setKecamatanList(kecs);
    } catch (err) {
      setWilayahError(
        toExternalApiFriendlyMessage(err, "layanan data wilayah SIMPEG")
      );
    } finally {
      setLoadingKec(false);
    }
  };

  const handleKecamatanChange = async (val: string) => {
    const found = kecamatanList.find((k) => k.value === val);
    setKecamatanId(val);
    setKecamatanNama(found?.label || "");
    clearFieldError("kecamatanId");

    setDesaId("");
    setDesaNama("");
    setDesaList([]);

    if (!val) return;
    setLoadingDesa(true);
    setWilayahError("");
    try {
      const desas = await fetchWilayah("DESA_KELURAHAN", val);
      setDesaList(desas);
    } catch (err) {
      setWilayahError(
        toExternalApiFriendlyMessage(err, "layanan data wilayah SIMPEG")
      );
    } finally {
      setLoadingDesa(false);
    }
  };

  const handleDesaChange = (val: string) => {
    const found = desaList.find((d) => d.value === val);
    setDesaId(val);
    setDesaNama(found?.label || "");
    clearFieldError("desaId");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const errors: Record<string, string> = {};
    const cleanNik = nik.replace(/\D/g, "");
    const cleanEmail = email.trim();

    if (!namaLengkap.trim()) errors.namaLengkap = "Nama Lengkap & Gelar wajib diisi.";
    if (cleanNik.length !== 16) errors.nik = "NIK wajib 16 digit angka.";
    if (!jenisKelamin) errors.jenisKelamin = "Jenis kelamin wajib dipilih.";
    if (!tanggalLahir) errors.tanggalLahir = "Tanggal lahir wajib diisi.";
    if (!tempatLahir.trim()) errors.tempatLahir = "Tempat lahir wajib diisi.";
    if (!agama) errors.agama = "Agama wajib dipilih.";
    if (!statusPerkawinan) errors.statusPerkawinan = "Status perkawinan wajib dipilih.";
    if (!pendidikanTerakhir) errors.pendidikanTerakhir = "Pendidikan terakhir wajib dipilih.";
    if (!noHp.trim()) errors.noHp = "Nomor Handphone / WhatsApp wajib diisi.";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errors.email = "Email valid wajib diisi.";
    }
    if (!asalInstansi.trim()) errors.asalInstansi = "Asal instansi wajib diisi.";
    if (!alamatInstansi.trim()) {
      errors.alamatInstansi = "Alamat lengkap instansi wajib diisi.";
    }

    if (!provinsiId) errors.provinsiId = "Provinsi wajib dipilih.";
    if (!kabupatenId) errors.kabupatenId = "Kabupaten / Kota wajib dipilih.";
    if (!kecamatanId) errors.kecamatanId = "Kecamatan wajib dipilih.";
    if (!desaId) errors.desaId = "Desa / Gampong wajib dipilih.";
    if (!alamatDetail.trim()) errors.alamatDetail = "Alamat detail wajib diisi.";

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setErrorMsg("Mohon lengkapi seluruh kolom wajib yang ditandai.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fotoProfil,
        namaLengkap: namaLengkap.trim(),
        nik: cleanNik,
        jenisKelamin,
        tanggalLahir,
        tempatLahir: tempatLahir.trim(),
        agama,
        statusPerkawinan,
        pendidikanTerakhir,
        noHp: noHp.trim(),
        email: cleanEmail,
        asalInstansi: asalInstansi.trim(),
        alamatInstansi: alamatInstansi.trim(),
        provinsiId,
        provinsiNama,
        kabupatenId,
        kabupatenNama,
        kecamatanId,
        kecamatanNama,
        desaId,
        desaNama,
        alamatDetail: alamatDetail.trim(),
      };

      const url = isEdit
        ? `/api/pelatihan/instruktur-outsourcing/${editingData!.id}`
        : `/api/pelatihan/instruktur-outsourcing`;
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok || !json) {
        throw new Error(json?.message || "Gagal menyimpan data instruktur.");
      }

      showToast({
        type: "success",
        title: isEdit ? "Data Instruktur Diperbarui" : "Instruktur Ditambahkan",
        message: json.message || "Data instruktur berhasil disimpan.",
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
    `w-full rounded-lg border px-3 py-2 text-[13px] text-black dark:text-white focus:outline-hidden focus:ring-2 transition-colors ${
      viewOnly
        ? "bg-slate-100/80 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 cursor-default"
        : "bg-white dark:bg-slate-900"
    } ${
      fieldErrors[field]
        ? "border-rose-500 dark:border-rose-500 focus:ring-rose-500/30"
        : "border-slate-300 dark:border-slate-700 focus:ring-blue-500/30"
    }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/65 backdrop-blur-[2px] overflow-y-auto"
    >
      <div className="relative w-[96vw] max-w-[1540px] rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-800 text-white dark:bg-blue-600 shadow-xs">
              {viewOnly ? (
                <IconUserCircleFill className="h-5 w-5" />
              ) : isEdit ? (
                <IconEditFill className="h-5 w-5" />
              ) : (
                <IconPlusFill className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-black dark:text-white">
                {viewOnly
                  ? "Detail Data Instruktur Outsourcing"
                  : isEdit
                    ? "Ubah Data Instruktur Outsourcing"
                    : "Tambah Instruktur Outsourcing"}
              </h3>
              <p className="text-xs text-black/65 dark:text-slate-400">
                {viewOnly
                  ? "Rincian identitas instruktur outsourcing dan alamat domisili."
                  : "Lengkapi data identitas instruktur dan alamat domisili."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup modal"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-2 text-black/50 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <IconCloseFill className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form noValidate onSubmit={handleSubmit}>
          <div className="p-4 sm:p-5 space-y-4 max-h-[86vh] overflow-y-auto">
            {errorMsg && (
              <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-[13px] font-medium text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* CARD 1: Data Identitas Instruktur */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-800/30 space-y-3.5">
                <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                  1. Data Identitas Instruktur
                </h4>

                {/* 1. Foto Profil (Opsional) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    {fotoProfil ? (
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoOpen(true)}
                        title="Klik untuk memperbesar foto"
                        className="group h-full w-full cursor-pointer"
                      >
                        <img
                          src={fotoProfil}
                          alt="Foto Profil Instruktur"
                          className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                      </button>
                    ) : namaLengkap.trim() ? (
                      <div className="flex h-full w-full items-center justify-center bg-blue-100 text-2xl font-bold uppercase text-blue-800 dark:bg-blue-900/40 dark:text-blue-200 select-none">
                        {namaLengkap.trim().charAt(0).toUpperCase()}
                      </div>
                    ) : (
                      <IconUserCircleFill className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                    )}
                    {compressingFoto && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <IconRefreshFill className="h-5 w-5 animate-spin text-white" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-black dark:text-white">
                      Foto Profil{" "}
                      <span className="text-xs font-normal text-black/60 dark:text-slate-400">
                        (Opsional — JPG, PNG, WEBP)
                      </span>
                    </div>
                    <p className="text-xs text-black/60 dark:text-slate-400">
                      {viewOnly
                        ? fotoProfil
                          ? "Klik foto di samping untuk melihat ukuran penuh."
                          : "Belum ada foto profil."
                        : "Foto akan dikompresi ringan secara otomatis tanpa mengurangi kualitas tampilan."}
                    </p>
                    {!viewOnly && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-800 dark:text-blue-300 cursor-pointer">
                          <span>{fotoProfil ? "Ganti Foto" : "Pilih Foto"}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handlePhotoChange}
                            className="hidden"
                          />
                        </label>
                        {fotoProfil && (
                          <button
                            type="button"
                            onClick={() => {
                              setFotoProfil(null);
                              setFotoInfo("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-600 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500 dark:bg-slate-800 dark:text-rose-400 cursor-pointer"
                          >
                            <IconTrashFill className="h-3.5 w-3.5" />
                            Hapus Foto
                          </button>
                        )}
                        {fotoInfo && (
                          <span className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400">
                            {fotoInfo}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {/* 2. Nama Lengkap & Gelar */}
                  <div>
                    <label className="block text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      Nama Lengkap & Gelar <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={viewOnly}
                      value={namaLengkap}
                      onChange={(e) => {
                        setNamaLengkap(e.target.value);
                        clearFieldError("namaLengkap");
                      }}
                      placeholder="Contoh: Budi Santoso, S.T."
                      className={getInputClass("namaLengkap")}
                    />
                    {fieldErrors.namaLengkap && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.namaLengkap}
                      </p>
                    )}
                  </div>

                  {/* 3. NIK */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      NIK (16 Digit) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      disabled={viewOnly}
                      value={nik}
                      onChange={(e) => {
                        setNik(e.target.value.replace(/\D/g, "").slice(0, 16));
                        clearFieldError("nik");
                      }}
                      placeholder="1171xxxxxxxxxxxx"
                      className={`${getInputClass("nik")} font-mono`}
                    />
                    {fieldErrors.nik && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.nik}
                      </p>
                    )}
                  </div>

                  {/* 4. Jenis Kelamin */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Jenis Kelamin <span className="text-rose-500">*</span>
                    </label>
                    <div
                      className={
                        fieldErrors.jenisKelamin
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={jenisKelamin}
                        onChange={(val) => {
                          setJenisKelamin(val);
                          clearFieldError("jenisKelamin");
                        }}
                        options={JENIS_KELAMIN_OPTIONS}
                        placeholder="Pilih Jenis Kelamin"
                        disabled={viewOnly}
                        searchable={false}
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.jenisKelamin && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.jenisKelamin}
                      </p>
                    )}
                  </div>

                  {/* 5. Tanggal Lahir */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Tanggal Lahir <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      disabled={viewOnly}
                      value={tanggalLahir}
                      onChange={(e) => {
                        setTanggalLahir(e.target.value);
                        clearFieldError("tanggalLahir");
                      }}
                      className={getInputClass("tanggalLahir")}
                    />
                    {fieldErrors.tanggalLahir && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tanggalLahir}
                      </p>
                    )}
                  </div>

                  {/* 6. Tempat Lahir (Sesuai SK/Ijazah) */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Tempat Lahir (Sesuai SK/Ijazah){" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={viewOnly}
                      value={tempatLahir}
                      onChange={(e) => {
                        setTempatLahir(e.target.value);
                        clearFieldError("tempatLahir");
                      }}
                      placeholder="Contoh: Banda Aceh"
                      className={getInputClass("tempatLahir")}
                    />
                    {fieldErrors.tempatLahir && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.tempatLahir}
                      </p>
                    )}
                  </div>

                  {/* 7. Agama */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Agama <span className="text-rose-500">*</span>
                    </label>
                    <div
                      className={
                        fieldErrors.agama ? "rounded-xl ring-2 ring-rose-500" : ""
                      }
                    >
                      <SearchableSelect
                        value={agama}
                        onChange={(val) => {
                          setAgama(val);
                          clearFieldError("agama");
                        }}
                        options={AGAMA_OPTIONS}
                        placeholder="Pilih Agama"
                        disabled={viewOnly}
                        searchable={false}
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.agama && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.agama}
                      </p>
                    )}
                  </div>

                  {/* 8. Status Perkawinan */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Status Perkawinan <span className="text-rose-500">*</span>
                    </label>
                    <div
                      className={
                        fieldErrors.statusPerkawinan
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={statusPerkawinan}
                        onChange={(val) => {
                          setStatusPerkawinan(val);
                          clearFieldError("statusPerkawinan");
                        }}
                        options={STATUS_PERKAWINAN_OPTIONS}
                        placeholder="Pilih Status Perkawinan"
                        disabled={viewOnly}
                        searchable={false}
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.statusPerkawinan && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.statusPerkawinan}
                      </p>
                    )}
                  </div>

                  {/* 9. Pendidikan Terakhir */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      Pendidikan Terakhir <span className="text-rose-500">*</span>
                    </label>
                    <div
                      className={
                        fieldErrors.pendidikanTerakhir
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={pendidikanTerakhir}
                        onChange={(val) => {
                          setPendidikanTerakhir(val);
                          clearFieldError("pendidikanTerakhir");
                        }}
                        options={PENDIDIKAN_OPTIONS}
                        placeholder="Pilih Pendidikan Terakhir"
                        disabled={viewOnly}
                        searchable={false}
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.pendidikanTerakhir && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.pendidikanTerakhir}
                      </p>
                    )}
                  </div>

                  {/* 10. Nomor Handphone / WhatsApp */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-black dark:text-slate-200 mb-1.5">
                      No. Handphone / WhatsApp{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      disabled={viewOnly}
                      value={noHp}
                      onChange={(e) => {
                        setNoHp(e.target.value.replace(/[^0-9+]/g, ""));
                        clearFieldError("noHp");
                      }}
                      placeholder="08xxxxxxxxxx"
                      className={getInputClass("noHp")}
                    />
                    {fieldErrors.noHp && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.noHp}
                      </p>
                    )}
                  </div>

                  {/* 11. Email */}
                  <div className="sm:col-span-2 xl:col-span-3">
                    <label className="block text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      disabled={viewOnly}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError("email");
                      }}
                      placeholder="instruktur@email.com"
                      className={getInputClass("email")}
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* KOLOM KANAN: CARD 2 (Alamat Domisili) & CARD 3 (Asal Instansi) */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                {/* CARD 2: Alamat Domisili (Master Wilayah SIMPEG) */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
                  <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                    2. Alamat Domisili
                  </h4>

                {wilayahError && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    {wilayahError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* 1. Provinsi */}
                  <div>
                    <label className="flex items-center justify-between text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      <span>
                        Provinsi <span className="text-rose-500">*</span>
                      </span>
                      {loadingProv && (
                        <IconRefreshFill className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      )}
                    </label>
                    <div
                      className={
                        fieldErrors.provinsiId
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={provinsiId}
                        onChange={(val) => void handleProvinsiChange(val)}
                        options={provinsiList}
                        placeholder={
                          loadingProv ? "Memuat provinsi..." : "Pilih Provinsi"
                        }
                        searchPlaceholder="Cari provinsi..."
                        disabled={viewOnly || loadingProv}
                        searchable
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.provinsiId && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.provinsiId}
                      </p>
                    )}
                  </div>

                  {/* 2. Kabupaten/Kota */}
                  <div>
                    <label className="flex items-center justify-between text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      <span>
                        Kabupaten / Kota <span className="text-rose-500">*</span>
                      </span>
                      {loadingKab && (
                        <IconRefreshFill className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      )}
                    </label>
                    <div
                      className={
                        fieldErrors.kabupatenId
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={kabupatenId}
                        onChange={(val) => void handleKabupatenChange(val)}
                        options={kabupatenList}
                        placeholder={
                          loadingKab
                            ? "Memuat kabupaten/kota..."
                            : !provinsiId
                            ? "Pilih Provinsi terlebih dahulu"
                            : "Pilih Kabupaten / Kota"
                        }
                        searchPlaceholder="Cari kabupaten/kota..."
                        disabled={viewOnly || !provinsiId || loadingKab}
                        searchable
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.kabupatenId && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.kabupatenId}
                      </p>
                    )}
                  </div>

                  {/* 3. Kecamatan */}
                  <div>
                    <label className="flex items-center justify-between text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      <span>
                        Kecamatan <span className="text-rose-500">*</span>
                      </span>
                      {loadingKec && (
                        <IconRefreshFill className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      )}
                    </label>
                    <div
                      className={
                        fieldErrors.kecamatanId
                          ? "rounded-xl ring-2 ring-rose-500"
                          : ""
                      }
                    >
                      <SearchableSelect
                        value={kecamatanId}
                        onChange={(val) => void handleKecamatanChange(val)}
                        options={kecamatanList}
                        placeholder={
                          loadingKec
                            ? "Memuat kecamatan..."
                            : !kabupatenId
                            ? "Pilih Kabupaten/Kota terlebih dahulu"
                            : "Pilih Kecamatan"
                        }
                        searchPlaceholder="Cari kecamatan..."
                        disabled={viewOnly || !kabupatenId || loadingKec}
                        searchable
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.kecamatanId && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.kecamatanId}
                      </p>
                    )}
                  </div>

                  {/* 4. Desa / Gampong */}
                  <div>
                    <label className="flex items-center justify-between text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      <span>
                        Desa / Gampong <span className="text-rose-500">*</span>
                      </span>
                      {loadingDesa && (
                        <IconRefreshFill className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      )}
                    </label>
                    <div
                      className={
                        fieldErrors.desaId ? "rounded-xl ring-2 ring-rose-500" : ""
                      }
                    >
                      <SearchableSelect
                        value={desaId}
                        onChange={handleDesaChange}
                        options={desaList}
                        placeholder={
                          loadingDesa
                            ? "Memuat desa/gampong..."
                            : !kecamatanId
                            ? "Pilih Kecamatan terlebih dahulu"
                            : "Pilih Desa / Gampong"
                        }
                        searchPlaceholder="Cari desa/gampong..."
                        disabled={viewOnly || !kecamatanId || loadingDesa}
                        searchable
                        clearable={false}
                        showResetOption={false}
                      />
                    </div>
                    {fieldErrors.desaId && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.desaId}
                      </p>
                    )}
                  </div>

                  {/* 5. Alamat Detail */}
                  <div className="sm:col-span-2">
                    <label className="block text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      Alamat Detail (Jalan, No. Rumah, Dusun/Lorong, RT/RW){" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      disabled={viewOnly}
                      value={alamatDetail}
                      onChange={(e) => {
                        setAlamatDetail(e.target.value);
                        clearFieldError("alamatDetail");
                      }}
                      placeholder="Contoh: Jl. T. Nyak Arief No. 12, Dusun Melati, RT 02 / RW 01"
                      className={getInputClass("alamatDetail")}
                    />
                    {fieldErrors.alamatDetail && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.alamatDetail}
                      </p>
                    )}
                  </div>
                </div>
                </div>

                {/* CARD 3: Data Asal Instansi */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-800/30 space-y-3">
                  <h4 className="text-[13px] font-bold uppercase tracking-wider text-black dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                    3. Data Asal Instansi
                  </h4>

                  <div>
                    <label className="block text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      Asal Instansi <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={viewOnly}
                      value={asalInstansi}
                      onChange={(e) => {
                        setAsalInstansi(e.target.value);
                        clearFieldError("asalInstansi");
                      }}
                      placeholder="Contoh: PT Karya Mandiri / LPK Aceh / Universitas Syiah Kuala"
                      className={getInputClass("asalInstansi")}
                    />
                    {fieldErrors.asalInstansi && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.asalInstansi}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[12.5px] font-semibold text-black dark:text-slate-200 mb-1">
                      Alamat Lengkap Instansi{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      disabled={viewOnly}
                      value={alamatInstansi}
                      onChange={(e) => {
                        setAlamatInstansi(e.target.value);
                        clearFieldError("alamatInstansi");
                      }}
                      placeholder="Contoh: Jl. Teuku Umar No. 45, Banda Aceh"
                      className={getInputClass("alamatInstansi")}
                    />
                    {fieldErrors.alamatInstansi && (
                      <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.alamatInstansi}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Modal */}
          <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
            {viewOnly ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                {canEdit && !editingData?.deletedAt && (
                  <button
                    type="button"
                    onClick={() => setViewOnly(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 px-5 py-2 text-[13.5px] font-semibold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <IconEditFill className="h-4 w-4" />
                    <span>Ubah</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (isEdit && initialMode === "detail") {
                      setViewOnly(true);
                    } else {
                      onClose();
                    }
                  }}
                  disabled={submitting}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || compressingFoto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-800 hover:bg-blue-900 dark:bg-blue-600 dark:hover:bg-blue-500 px-5 py-2 text-[13.5px] font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <IconCheckCircleFill className="h-4 w-4" />
                  <span>
                    {submitting
                      ? "Menyimpan..."
                      : isEdit
                        ? "Simpan Perubahan"
                        : "Simpan Instruktur"}
                  </span>
                </button>
              </>
            )}
          </div>
        </form>
      </div>

      {/* Modal Preview Foto Profil (Ukuran Besar) */}
      {previewPhotoOpen && fotoProfil && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setPreviewPhotoOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-black dark:text-white truncate">
                  {namaLengkap || "Pratinjau Foto Profil"}
                </h3>
                {nik && (
                  <p className="text-xs font-mono text-black/60 dark:text-slate-400">
                    NIK: {nik}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoOpen(false)}
                className="rounded-lg p-1.5 text-black/60 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <IconCloseFill className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              <img
                src={fotoProfil}
                alt={namaLengkap || "Foto Profil Instruktur"}
                className="max-h-[65vh] w-auto rounded-xl object-contain shadow-md border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="flex justify-end px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setPreviewPhotoOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
