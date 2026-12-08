"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import { FileUp, X } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { safeParseJson, toUserFriendlyMessage } from "@/lib/error-messages";
import { PROGLAT_PROGRAM_TYPE_OPTIONS } from "@/lib/proglat-types";
import {
  IconBookFill,
  IconCheckCircleFill,
  IconCloseFill,
  IconPlusFill,
  IconSearchFill,
  IconTrashFill,
} from "@/components/icons/FilledIcons";

interface JenisUnitOption {
  id: string;
  jenisUnit: string;
}

interface SkkniUnitSearchItem {
  id: string;
  code: string;
  title: string;
  skkniId: string;
  skkni: {
    id: string;
    numberKepmen: string;
    sector: string;
    availability: string;
  };
}

interface ManualTopicDraft {
  id: string;
  code: string;
  title: string;
  duration: number;
  jenisUnitId: string;
  skkniId: string | null;
  skkniUnitId: string | null;
}

interface ProglatManualModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (programTitle: string) => void;
}

export function ProglatManualModal({
  open,
  onClose,
  onSaved,
}: ProglatManualModalProps) {
  const { showToast } = useToast();

  const [jenisUnitList, setJenisUnitList] = useState<JenisUnitOption[]>([]);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("offline");
  const [vocationalName, setVocationalName] = useState("");
  const [subVocationalName, setSubVocationalName] = useState("");

  // PDF Opsional
  const [uploadedPdfUri, setUploadedPdfUri] = useState<string | null>(null);
  const [uploadedPdfName, setUploadedPdfName] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  // Unit Kompetensi
  const [topics, setTopics] = useState<ManualTopicDraft[]>([]);
  const [showSkkniBox, setShowSkkniBox] = useState(false);
  const [skkniQuery, setSkkniQuery] = useState("");
  const [skkniSearching, setSkkniSearching] = useState(false);
  const [skkniResults, setSkkniResults] = useState<SkkniUnitSearchItem[]>([]);

  const [saving, setSaving] = useState(false);

  const teknisJenisUnitId = useMemo(() => {
    const found = jenisUnitList.find(
      (j) => j.jenisUnit.trim().toLowerCase() === "teknis"
    );
    return found?.id || "";
  }, [jenisUnitList]);

  useEffect(() => {
    if (!open) return;
    setCode("");
    setTitle("");
    setType("offline");
    setVocationalName("");
    setSubVocationalName("");
    setUploadedPdfUri(null);
    setUploadedPdfName(null);
    setTopics([]);
    setShowSkkniBox(false);
    setSkkniQuery("");

    fetch("/api/jenis-unit-kompetensi?status=aktif&limit=50", {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j.data)) {
          setJenisUnitList(
            j.data.map((d: { id: string; jenisUnit: string }) => ({
              id: d.id,
              jenisUnit: d.jenisUnit,
            }))
          );
        }
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !showSkkniBox) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSkkniSearching(true);
      try {
        const qs = new URLSearchParams();
        if (skkniQuery.trim()) qs.set("q", skkniQuery.trim());
        const res = await fetch(`/api/skkni/units-search?${qs.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await res.json();
        if (res.ok) {
          setSkkniResults(json.data || []);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      } finally {
        setSkkniSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, showSkkniBox, skkniQuery]);

  if (!open) return null;

  const totalDuration = topics.reduce(
    (sum, t) => sum + (Number(t.duration) || 0),
    0
  );

  const handleUploadPdf = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPdf(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/proglat/upload-pdf", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.uri) {
        throw new Error(json.message || "Gagal mengunggah PDF.");
      }
      setUploadedPdfUri(json.uri);
      setUploadedPdfName(json.fileName || file.name);
      showToast({
        type: "success",
        title: "PDF Diunggah",
        message: `File ${json.fileName || file.name} siap disimpan.`,
      });
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Mengunggah PDF",
        message: toUserFriendlyMessage(error, "Gagal mengunggah dokumen PDF."),
      });
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleAddManualTopic = () => {
    setTopics((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        code: "",
        title: "",
        duration: 0,
        jenisUnitId: "",
        skkniId: null,
        skkniUnitId: null,
      },
    ]);
  };

  const handleAddSkkniTopic = (unit: SkkniUnitSearchItem | null) => {
    if (!unit) return;
    setTopics((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        code: unit.code,
        title: unit.title,
        duration: 0,
        jenisUnitId: teknisJenisUnitId,
        skkniId: unit.skkniId,
        skkniUnitId: unit.id,
      },
    ]);
    setShowSkkniBox(false);
    setSkkniQuery("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast({
        type: "error",
        title: "Judul Program Wajib Diisi",
        message: "Silakan isi judul program pelatihan.",
      });
      return;
    }

    const emptyTopicTitle = topics.some((t) => !t.title.trim());
    if (emptyTopicTitle) {
      showToast({
        type: "error",
        title: "Judul Unit Kosong",
        message: "Pastikan seluruh baris unit kompetensi memiliki judul.",
      });
      return;
    }

    const missingJenis = topics.filter((t) => !t.jenisUnitId);
    if (missingJenis.length > 0) {
      showToast({
        type: "error",
        title: "Jenis Unit Belum Lengkap",
        message: `Terdapat ${missingJenis.length} unit kompetensi yang belum dipilih Jenis Unit-nya.`,
      });
      return;
    }

    setSaving(true);
    try {
      const programId = crypto.randomUUID();
      const res = await fetch("/api/proglat/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: {
            id: programId,
            code: code.trim() || null,
            title: title.trim(),
            type: type || "offline",
            publishedAt: new Date().toISOString(),
            downloadMaterialUri: uploadedPdfUri || null,
            vocationalName: vocationalName.trim() || null,
            subVocationalName: subVocationalName.trim() || null,
            status: "private_manual",
            version: 1,
          },
          topics: topics.map((t) => ({
            id: t.id,
            code: t.code.trim() || null,
            title: t.title.trim(),
            duration: Math.max(0, Math.round(Number(t.duration) || 0)),
            jenisUnitId: t.jenisUnitId,
            skkniId: t.skkniId,
            skkniUnitId: t.skkniUnitId,
            isManualEdited: true,
          })),
          isManualEdited: true,
        }),
      });

      const json = await safeParseJson<{ message?: string }>(res);
      if (!res.ok) {
        throw new Error(json?.message || "Gagal menyimpan program manual.");
      }

      onSaved(title.trim());
      onClose();
    } catch (error) {
      showToast({
        type: "error",
        title: "Gagal Menyimpan Program",
        message: toUserFriendlyMessage(
          error,
          "Terjadi kesalahan saat menyimpan program pelatihan manual."
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const jenisSelectOptions = jenisUnitList.map((j) => ({
    value: j.id,
    label: j.jenisUnit,
  }));

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5 backdrop-blur-[2px]"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-700 text-white">
              <IconBookFill className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-[16px] font-bold text-black dark:text-white">
                Tambah Program Private (Manual)
              </h3>
              <p className="text-[12.5px] text-black/70 dark:text-slate-300">
                Input program pelatihan internal secara manual tanpa perlu
                koneksi SISNAKER.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Tutup modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-black hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <IconCloseFill className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-[13px]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="mb-1.5 block font-semibold text-black dark:text-white">
                Kode Program (Opsional)
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Mis. PRG-PRIV-001"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-black outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="mb-1.5 block font-semibold text-black dark:text-white">
                Judul Program <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Masukkan judul program pelatihan..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-black outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1.5 block font-semibold text-black dark:text-white">
                Tipe Program
              </label>
              <SearchableSelect
                value={type}
                onChange={(val) => setType(val || "offline")}
                placeholder="Pilih tipe"
                searchable={false}
                clearable={false}
                options={PROGLAT_PROGRAM_TYPE_OPTIONS}
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1.5 block font-semibold text-black dark:text-white">
                Kejuruan (Opsional)
              </label>
              <input
                type="text"
                value={vocationalName}
                onChange={(e) => setVocationalName(e.target.value)}
                placeholder="Mis. Teknologi Informasi dan Komunikasi"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-black outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="mb-1.5 block font-semibold text-black dark:text-white">
                Sub Kejuruan (Opsional)
              </label>
              <input
                type="text"
                value={subVocationalName}
                onChange={(e) => setSubVocationalName(e.target.value)}
                placeholder="Mis. Pemrograman Web"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-black outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {/* Dokumen PDF Program (Opsional) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-black dark:text-white">
                  Dokumen PDF Program{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (Opsional)
                  </span>
                </div>
                <p className="text-[11.5px] text-black/65 dark:text-slate-400">
                  Boleh dikosongkan atau unggah file PDF silabus/program (maks.
                  15 MB).
                </p>
              </div>

              <div className="flex items-center gap-2">
                {uploadedPdfUri ? (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <span className="max-w-[220px] truncate">
                      {uploadedPdfName || "Dokumen.pdf"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedPdfUri(null);
                        setUploadedPdfName(null);
                      }}
                      title="Hapus PDF"
                      className="rounded p-0.5 hover:bg-emerald-200/60 dark:hover:bg-emerald-900 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-black shadow-2xs transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer">
                    <FileUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      {uploadingPdf ? "Mengunggah..." : "Pilih File PDF"}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={uploadingPdf}
                      onChange={(e) => {
                        void handleUploadPdf(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Daftar Unit Kompetensi */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-black dark:text-white">
                  Daftar Unit Kompetensi ({topics.length} Modul &bull;{" "}
                  {totalDuration} JP)
                </div>
                <p className="text-[11.5px] text-black/65 dark:text-slate-400">
                  Tambahkan unit kompetensi dari master SKKNI atau input manual.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSkkniBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 cursor-pointer"
                >
                  <IconSearchFill className="h-3.5 w-3.5" />
                  Tambah dari SKKNI
                </button>
                <button
                  type="button"
                  onClick={handleAddManualTopic}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
                >
                  <IconPlusFill className="h-3.5 w-3.5" />
                  Tambah Unit Manual
                </button>
              </div>
            </div>

            {showSkkniBox && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900/60 dark:bg-blue-950/20">
                <Combobox
                  value={null as SkkniUnitSearchItem | null}
                  onChange={handleAddSkkniTopic}
                >
                  <div className="relative">
                    <IconSearchFill className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <ComboboxInput
                      autoFocus
                      displayValue={() => skkniQuery}
                      onChange={(e) => setSkkniQuery(e.target.value)}
                      placeholder="Cari kode atau judul unit SKKNI..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-black outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <ComboboxOptions
                    static
                    className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-200/80 dark:border-slate-800 dark:bg-slate-950 dark:divide-slate-800"
                  >
                    {skkniSearching ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-500">
                        Mencari unit SKKNI...
                      </div>
                    ) : skkniResults.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-slate-500">
                        Unit SKKNI tidak ditemukan.
                      </div>
                    ) : (
                      skkniResults.map((u) => (
                        <ComboboxOption
                          key={u.id}
                          value={u}
                          className="cursor-pointer px-3 py-2 text-xs data-[focus]:bg-blue-50 dark:data-[focus]:bg-slate-800"
                        >
                          <div className="font-mono font-bold text-blue-800 dark:text-blue-400">
                            {u.code}
                          </div>
                          <div className="text-black dark:text-white">
                            {u.title}
                          </div>
                        </ComboboxOption>
                      ))
                    )}
                  </ComboboxOptions>
                </Combobox>
              </div>
            )}

            {topics.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Belum ada unit kompetensi. Klik{" "}
                <strong>Tambah dari SKKNI</strong> atau{" "}
                <strong>Tambah Unit Manual</strong> di atas.
              </div>
            ) : (
              <div className="space-y-2.5">
                {topics.map((t, idx) => (
                  <div
                    key={t.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 items-start dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Kode Unit #{idx + 1}
                      </label>
                      <input
                        type="text"
                        value={t.code}
                        onChange={(e) =>
                          setTopics((prev) =>
                            prev.map((item) =>
                              item.id === t.id
                                ? { ...item, code: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Opsional"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Judul Unit <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={t.title}
                        onChange={(e) =>
                          setTopics((prev) =>
                            prev.map((item) =>
                              item.id === t.id
                                ? { ...item, title: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Judul unit kompetensi..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-black outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Durasi (JP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={t.duration}
                        onChange={(e) =>
                          setTopics((prev) =>
                            prev.map((item) =>
                              item.id === t.id
                                ? {
                                    ...item,
                                    duration: Math.max(
                                      0,
                                      Number(e.target.value) || 0
                                    ),
                                  }
                                : item
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-black outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Jenis Unit <span className="text-rose-600">*</span>
                      </label>
                      <SearchableSelect
                        value={t.jenisUnitId}
                        onChange={(val) =>
                          setTopics((prev) =>
                            prev.map((item) =>
                              item.id === t.id
                                ? { ...item, jenisUnitId: val }
                                : item
                            )
                          )
                        }
                        placeholder="Pilih..."
                        options={jenisSelectOptions}
                        size="sm"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end pt-5">
                      <button
                        type="button"
                        onClick={() =>
                          setTopics((prev) =>
                            prev.filter((item) => item.id !== t.id)
                          )
                        }
                        title="Hapus unit"
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <IconTrashFill className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/60">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || uploadingPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-[13px] font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
          >
            <IconCheckCircleFill className="h-4 w-4" />
            {saving ? "Menyimpan..." : "Simpan Program Manual"}
          </button>
        </div>
      </form>
    </div>
  );
}
