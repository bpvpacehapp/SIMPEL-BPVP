"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pin,
  Puzzle,
  RotateCw,
} from "lucide-react";
import { IconCloseFill } from "@/components/icons/FilledIcons";
import { useToast } from "@/components/providers/ToastProvider";

interface SisnakerTokenModalProps {
  open: boolean;
  subtitle?: string;
  submitLabel?: string;
  saving: boolean;
  tokenInput: string;
  tokenError: string | null;
  zIndexClass?: string;
  onChangeToken: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function SisnakerTokenModal({
  open,
  subtitle = "Token disimpan terenkripsi dan dipakai bersama oleh Peserta Daftar Ulang & Program Pelatihan.",
  submitLabel = "Simpan Token",
  saving,
  tokenInput,
  tokenError,
  zIndexClass = "z-50",
  onChangeToken,
  onClose,
  onSubmit,
}: SisnakerTokenModalProps) {
  const { showToast } = useToast();
  const [showToken, setShowToken] = useState(false);
  const [extensionInstalled, setExtensionInstalled] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowToken(false);
      setGuideOpen(false);
      return;
    }

    const checkExtension = () => {
      setExtensionInstalled(
        document.documentElement.dataset.sisnakerHelperInstalled === "1"
      );
    };

    checkExtension();
    window.addEventListener("sisnaker-helper-ready", checkExtension);
    return () => {
      window.removeEventListener("sisnaker-helper-ready", checkExtension);
    };
  }, [open]);

  if (!open) return null;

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
      onChangeToken(cleaned);
    } catch {
      showToast({
        type: "error",
        title: "Gagal Membaca Clipboard",
        message: "Izinkan akses clipboard atau tempel manual dengan Ctrl+V.",
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-blue-800 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-black dark:text-white">
                Bearer Token API SISNAKER (Kemnaker)
              </h2>
              <p className="text-xs text-black/80 dark:text-slate-300">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 text-black hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <IconCloseFill className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={onSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {tokenError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {tokenError}
            </div>
          )}

          {/* Field Bearer Token */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-black dark:text-white">
              Bearer Token
            </label>
            <div className="flex items-center overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950">
              <span className="shrink-0 select-none border-r border-slate-300 bg-slate-100 px-3 py-2.5 font-mono text-xs font-bold text-black dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                Bearer
              </span>
              <input
                type={showToken ? "text" : "password"}
                required
                value={tokenInput}
                onChange={(e) => onChangeToken(e.target.value)}
                placeholder="Tempel token di sini..."
                className="min-w-0 flex-1 bg-transparent px-3 py-2.5 font-mono text-xs text-black outline-none placeholder:text-slate-500 dark:text-white dark:placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                title={showToken ? "Sembunyikan token" : "Lihat token"}
                className="shrink-0 px-2.5 py-2.5 text-black hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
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
                className="shrink-0 border-l border-slate-200 px-3 py-2.5 text-black hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Clipboard className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-[11.5px] text-black/80 dark:text-slate-300">
              Cukup tempel token tanpa awalan{" "}
              <strong className="font-mono">Bearer</strong>.
            </p>
          </div>

          {/* Baris Unduh Ekstensi (Clean Operate-style) */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-0">
              {extensionInstalled ? (
                <div className="flex items-center gap-2 text-xs font-bold text-black dark:text-white">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>Ekstensi SISNAKER Bearer Helper aktif</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-bold text-black dark:text-white">
                  <Puzzle className="h-4 w-4 shrink-0 text-slate-800 dark:text-slate-200" />
                  <span>Ekstensi Pengambil Token Belum Terpasang</span>
                </div>
              )}
              <p className="mt-0.5 text-[11.5px] text-black/85 dark:text-slate-300">
                {extensionInstalled ? (
                  <>
                    Gunakan ikon ekstensi di browser untuk{" "}
                    <strong>menarik &amp; mengirim token otomatis</strong>.
                  </>
                ) : (
                  <>
                    Unduh paket ekstensi <strong>.zip</strong> untuk menarik
                    token tanpa membuka DevTools.
                  </>
                )}
              </p>
            </div>

            <a
              href="/api/extensions/sisnaker-helper"
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                extensionInstalled
                  ? "border border-slate-300 bg-white text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                  : "bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              {extensionInstalled ? "Unduh Ulang (.zip)" : "Unduh Ekstensi (.zip)"}
            </a>
          </div>

          {/* Dropdown Panduan Langkah-Langkah */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              aria-expanded={guideOpen}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <div>
                <div className="text-[13px] font-bold text-black dark:text-white">
                  Panduan Memasang Ekstensi &amp; Mengambil Bearer Token
                </div>
                <div className="text-xs text-black/80 dark:text-slate-300">
                  Klik untuk {guideOpen ? "menutup" : "melihat"} langkah-langkah
                  lengkap
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-black transition-transform duration-200 dark:text-slate-200 ${
                  guideOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {guideOpen && (
              <div className="divide-y divide-slate-200 border-t border-slate-200 px-5 py-4 text-[13px] text-black dark:divide-slate-800 dark:border-slate-800 dark:text-slate-100">
                {/* Bagian A: Cara Memasang Ekstensi */}
                <div className="pb-4">
                  <div className="mb-2.5 flex items-center gap-2 text-[13.5px] font-bold text-black dark:text-white">
                    <Puzzle className="h-4 w-4 shrink-0 text-blue-800 dark:text-blue-400" />
                    <span>A. Cara Memasang Ekstensi (Cukup 1 Kali Saja)</span>
                  </div>
                  <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-black dark:text-slate-200">
                    <li>
                      Klik tombol <strong>Unduh Ekstensi (.zip)</strong> di atas
                      untuk mengunduh file.
                    </li>
                    <li>
                      Buka folder <strong>Downloads</strong> di komputer Anda,
                      klik kanan file{" "}
                      <strong className="font-mono">
                        sisnaker-token-helper.zip
                      </strong>
                      , lalu pilih <strong>Extract All...</strong> (Ekstrak ke
                      folder).
                    </li>
                    <li>
                      <strong>Chrome / Edge:</strong> Buka tab baru, ketik{" "}
                      <strong className="font-mono">chrome://extensions</strong>{" "}
                      <em>
                        (atau{" "}
                        <strong className="font-mono">edge://extensions</strong>)
                      </em>{" "}
                      lalu tekan{" "}
                      <kbd className="rounded border border-slate-400 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-black dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                        Enter
                      </kbd>
                      , nyalakan <strong>Developer mode</strong> di pojok kanan
                      atas, klik <strong>Load unpacked</strong> lalu pilih
                      folder{" "}
                      <strong className="font-mono">sisnaker-token-helper</strong>
                      .
                    </li>
                    <li>
                      <strong>Mozilla Firefox:</strong> Buka tab baru, ketik{" "}
                      <strong className="font-mono">
                        about:debugging#/runtime/this-firefox
                      </strong>{" "}
                      lalu tekan{" "}
                      <kbd className="rounded border border-slate-400 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-black dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                        Enter
                      </kbd>
                      , klik <strong>Load Temporary Add-on...</strong> lalu
                      pilih file <strong className="font-mono">manifest.json</strong>{" "}
                      di dalam folder{" "}
                      <strong className="font-mono">sisnaker-token-helper</strong>
                      .
                    </li>
                    <li>
                      <em>(Disarankan)</em> Klik ikon{" "}
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Puzzle className="inline h-3.5 w-3.5" />
                        Puzzle
                      </span>{" "}
                      di pojok kanan atas browser, lalu klik ikon{" "}
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Pin className="inline h-3.5 w-3.5 text-blue-800 dark:text-blue-400" />
                        Pin
                      </span>{" "}
                      pada <strong>SISNAKER Bearer Helper</strong> agar ikonnya
                      selalu terlihat.
                    </li>
                  </ol>
                </div>

                {/* Bagian B: Cara Pakai Ekstensi */}
                <div className="py-4">
                  <div className="mb-2.5 flex items-center gap-2 text-[13.5px] font-bold text-black dark:text-white">
                    <KeyRound className="h-4 w-4 shrink-0 text-emerald-800 dark:text-emerald-400" />
                    <span>B. Cara Mengambil Key dari Website Resmi</span>
                  </div>
                  <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-black dark:text-slate-200">
                    <li>
                      Buka{" "}
                      <a
                        href="https://pelatihan.kemnaker.go.id"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-blue-800 underline dark:text-blue-400"
                      >
                        pelatihan.kemnaker.go.id
                      </a>{" "}
                      di tab baru, lalu <strong>Login</strong> dengan akun{" "}
                      <strong>SIAPkerja</strong> Anda.
                    </li>
                    <li>
                      Setelah masuk ke halaman dashboard,{" "}
                      <strong>muat ulang halaman</strong> dengan klik ikon{" "}
                      <span className="inline-flex items-center gap-1 font-bold">
                        <RotateCw className="inline h-3.5 w-3.5 text-blue-800 dark:text-blue-400" />
                        Refresh
                      </span>{" "}
                      di kiri atas browser atau tekan{" "}
                      <kbd className="rounded border border-slate-400 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-black dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                        Ctrl + R
                      </kbd>{" "}
                      /{" "}
                      <kbd className="rounded border border-slate-400 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-black dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                        F5
                      </kbd>
                      .
                    </li>
                    <li>
                      Klik ikon ekstensi <strong>Bearer Token Helper</strong> di
                      pojok kanan atas browser, pastikan tab{" "}
                      <strong>SISNAKER</strong> terpilih, lalu klik{" "}
                      <strong>Tarik Key dari Tab Kemnaker</strong>.
                    </li>
                  </ol>
                </div>

                {/* Bagian C: Cara Memasukkan ke SIMPEL */}
                <div className="pt-4 space-y-2.5">
                  <div className="text-[13.5px] font-bold text-black dark:text-white">
                    C. Pilih Cara Memasukkan Token ke SIMPEL
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-1.5 text-[12.5px] font-bold text-black dark:text-white">
                        Pilihan 1 — Kirim Langsung ke SIMPEL
                      </div>
                      <ol className="list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-black dark:text-slate-200">
                        <li>
                          Klik tombol <strong>Kirim Langsung ke SIMPEL</strong>{" "}
                          di dalam ekstensi hingga muncul keterangan berhasil.
                        </li>
                        <li>
                          Kembali ke website <strong>SIMPEL</strong> ini, lalu
                          tekan{" "}
                          <kbd className="rounded border border-slate-400 bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-black dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                            Ctrl + R
                          </kbd>{" "}
                          /{" "}
                          <span className="inline-flex items-center gap-0.5 font-bold">
                            <RotateCw className="inline h-3.5 w-3.5" />
                            Refresh
                          </span>{" "}
                          halaman SIMPEL agar token baru langsung aktif.
                        </li>
                      </ol>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                      <div className="mb-1.5 text-[12.5px] font-bold text-black dark:text-white">
                        Pilihan 2 — Salin &amp; Tempel Manual
                      </div>
                      <ol className="list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-black dark:text-slate-200">
                        <li>
                          Klik tombol <strong>Salin Bearer SISNAKER</strong> di
                          dalam ekstensi.
                        </li>
                        <li>
                          Klik ikon{" "}
                          <span className="inline-flex items-center gap-0.5 font-bold">
                            <Clipboard className="inline h-3.5 w-3.5" />
                            Tempel
                          </span>{" "}
                          di kotak <strong>Bearer</strong> di atas, lalu tekan{" "}
                          <strong>{submitLabel}</strong>.
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-[13px] font-semibold text-black hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !tokenInput.trim()}
              className="rounded-lg bg-blue-800 px-4 py-2 text-[13px] font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
            >
              {saving ? "Menyimpan..." : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
