"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X, MapPin, RotateCcw, Crosshair } from "lucide-react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

export interface LokasiPelatihanRow {
  id: string;
  namaLokasi: string;
  provinsiId: string;
  provinsiNama: string;
  kabupatenId: string;
  kabupatenNama: string;
  alamatLengkap: string | null;
  latitude: number | null;
  longitude: number | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface WilayahOption {
  id: string;
  kode: string;
  label: string;
  parentId: string | null;
  urutan: number;
}

interface GoogleMapsLike {
  maps?: {
    Map: new (
      el: HTMLElement,
      opts: {
        center: { lat: number; lng: number };
        zoom: number;
        mapTypeControl?: boolean;
        streetViewControl?: boolean;
        fullscreenControl?: boolean;
      }
    ) => {
      setCenter: (pos: { lat: number; lng: number }) => void;
      panTo: (pos: { lat: number; lng: number }) => void;
      addListener: (
        event: string,
        cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void
      ) => void;
    };
    Marker: new (opts: {
      position: { lat: number; lng: number };
      map: unknown;
      draggable?: boolean;
      title?: string;
    }) => {
      setPosition: (pos: { lat: number; lng: number }) => void;
      setMap: (map: unknown) => void;
      addListener: (
        event: string,
        cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void
      ) => void;
    };
  };
}

interface LokasiPelatihanModalProps {
  open: boolean;
  initialData: LokasiPelatihanRow | null;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const BANDA_ACEH_CENTER = { lat: 5.5483, lng: 95.3238 };
const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export function LokasiPelatihanModal({
  open,
  initialData,
  readOnly = false,
  onClose,
  onSaved,
}: LokasiPelatihanModalProps) {
  const isEdit = Boolean(initialData);

  const [namaLokasi, setNamaLokasi] = useState("");
  const [provinsiId, setProvinsiId] = useState("");
  const [provinsiNama, setProvinsiNama] = useState("");
  const [kabupatenId, setKabupatenId] = useState("");
  const [kabupatenNama, setKabupatenNama] = useState("");
  const [alamatLengkap, setAlamatLengkap] = useState("");
  const [latitudeStr, setLatitudeStr] = useState("");
  const [longitudeStr, setLongitudeStr] = useState("");

  const [provinsiList, setProvinsiList] = useState<WilayahOption[]>([]);
  const [kabupatenList, setKabupatenList] = useState<WilayahOption[]>([]);
  const [loadingProvinsi, setLoadingProvinsi] = useState(false);
  const [loadingKabupaten, setLoadingKabupaten] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mapsReady, setMapsReady] = useState(false);
  const [mapsError, setMapsError] = useState("");

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<InstanceType<
    NonNullable<GoogleMapsLike["maps"]>["Map"]
  > | null>(null);
  const markerInstanceRef = useRef<InstanceType<
    NonNullable<GoogleMapsLike["maps"]>["Marker"]
  > | null>(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (initialData) {
      setNamaLokasi(initialData.namaLokasi);
      setProvinsiId(initialData.provinsiId);
      setProvinsiNama(initialData.provinsiNama);
      setKabupatenId(initialData.kabupatenId);
      setKabupatenNama(initialData.kabupatenNama);
      setAlamatLengkap(initialData.alamatLengkap || "");
      setLatitudeStr(
        initialData.latitude !== null ? String(initialData.latitude) : ""
      );
      setLongitudeStr(
        initialData.longitude !== null ? String(initialData.longitude) : ""
      );
    } else {
      setNamaLokasi("");
      setProvinsiId("");
      setProvinsiNama("");
      setKabupatenId("");
      setKabupatenNama("");
      setAlamatLengkap("");
      setLatitudeStr("");
      setLongitudeStr("");
    }
  }, [open, initialData]);

  // Load Provinsi list once when modal opens
  useEffect(() => {
    if (!open || provinsiList.length > 0) return;
    let cancelled = false;
    setLoadingProvinsi(true);
    fetch("/api/wilayah?kategori=PROVINSI")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success && Array.isArray(json.data)) {
          setProvinsiList(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingProvinsi(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, provinsiList.length]);

  // Load Kabupaten list whenever provinsiId changes
  useEffect(() => {
    if (!open || !provinsiId) {
      setKabupatenList([]);
      return;
    }
    let cancelled = false;
    setLoadingKabupaten(true);
    fetch(
      `/api/wilayah?kategori=KABUPATEN_KOTA&parentId=${encodeURIComponent(provinsiId)}`
    )
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success && Array.isArray(json.data)) {
          setKabupatenList(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingKabupaten(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, provinsiId]);

  // Load Google Maps script when API key is configured
  useEffect(() => {
    if (!open || !GOOGLE_MAPS_API_KEY) return;
    const win = window as unknown as { google?: GoogleMapsLike };
    if (win.google?.maps) {
      setMapsReady(true);
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-simpel-gmaps="true"]'
    );
    if (existingScript) {
      const onLoad = () => setMapsReady(true);
      const onErr = () =>
        setMapsError("Gagal memuat Google Maps. Periksa koneksi atau API key.");
      existingScript.addEventListener("load", onLoad);
      existingScript.addEventListener("error", onErr);
      return () => {
        existingScript.removeEventListener("load", onLoad);
        existingScript.removeEventListener("error", onErr);
      };
    }

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`;
    script.async = true;
    script.defer = true;
    script.dataset.simpelGmaps = "true";
    script.onload = () => setMapsReady(true);
    script.onerror = () =>
      setMapsError("Gagal memuat Google Maps. Periksa koneksi atau API key.");
    document.head.appendChild(script);
  }, [open]);

  const parsedCoords = useMemo(() => {
    const lat = Number(latitudeStr);
    const lng = Number(longitudeStr);
    if (
      latitudeStr.trim() !== "" &&
      longitudeStr.trim() !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { lat, lng };
    }
    return null;
  }, [latitudeStr, longitudeStr]);

  // Initialize / update Google Map & draggable marker
  useEffect(() => {
    if (!open || !mapsReady || !mapContainerRef.current) return;
    const win = window as unknown as { google?: GoogleMapsLike };
    const gmaps = win.google?.maps;
    if (!gmaps) return;

    const initialCenter = parsedCoords || BANDA_ACEH_CENTER;

    if (!mapInstanceRef.current) {
      const map = new gmaps.Map(mapContainerRef.current, {
        center: initialCenter,
        zoom: parsedCoords ? 15 : 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      });

      const marker = new gmaps.Marker({
        position: initialCenter,
        map,
        draggable: !readOnly,
        title: "Geser pin untuk mengubah titik koordinat",
      });

      if (!readOnly) {
        marker.addListener("dragend", (e) => {
          if (!e.latLng) return;
          setLatitudeStr(e.latLng.lat().toFixed(6));
          setLongitudeStr(e.latLng.lng().toFixed(6));
        });

        map.addListener("click", (e) => {
          if (!e.latLng) return;
          const nextPos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          marker.setPosition(nextPos);
          setLatitudeStr(nextPos.lat.toFixed(6));
          setLongitudeStr(nextPos.lng.toFixed(6));
        });
      }

      mapInstanceRef.current = map;
      markerInstanceRef.current = marker;
    } else if (parsedCoords) {
      markerInstanceRef.current?.setPosition(parsedCoords);
      mapInstanceRef.current.panTo(parsedCoords);
    }
  }, [open, mapsReady, readOnly, parsedCoords]);

  // Reset map refs when modal closes
  useEffect(() => {
    if (!open) {
      mapInstanceRef.current = null;
      markerInstanceRef.current = null;
    }
  }, [open]);

  const provinsiOptions = useMemo(
    () =>
      provinsiList.map((p) => ({
        value: p.id,
        label: p.label,
        subLabel: p.kode,
      })),
    [provinsiList]
  );

  const kabupatenOptions = useMemo(
    () =>
      kabupatenList.map((k) => ({
        value: k.id,
        label: k.label,
        subLabel: k.kode,
      })),
    [kabupatenList]
  );

  if (!open) return null;

  const handleProvinsiChange = (nextId: string) => {
    const found = provinsiList.find((p) => p.id === nextId);
    setProvinsiId(nextId);
    setProvinsiNama(found?.label || "");
    setKabupatenId("");
    setKabupatenNama("");
  };

  const handleKabupatenChange = (nextId: string) => {
    const found = kabupatenList.find((k) => k.id === nextId);
    setKabupatenId(nextId);
    setKabupatenNama(found?.label || "");
  };

  const handleUseDefaultPoint = () => {
    setLatitudeStr(String(BANDA_ACEH_CENTER.lat));
    setLongitudeStr(String(BANDA_ACEH_CENTER.lng));
    markerInstanceRef.current?.setPosition(BANDA_ACEH_CENTER);
    mapInstanceRef.current?.panTo(BANDA_ACEH_CENTER);
  };

  const handleClearCoords = () => {
    setLatitudeStr("");
    setLongitudeStr("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    setError("");
    if (!namaLokasi.trim()) {
      setError("Nama lokasi wajib diisi.");
      return;
    }
    if (!provinsiId || !provinsiNama) {
      setError("Provinsi wajib dipilih.");
      return;
    }
    if (!kabupatenId || !kabupatenNama) {
      setError("Kabupaten / Kota wajib dipilih.");
      return;
    }

    const hasLat = latitudeStr.trim() !== "";
    const hasLng = longitudeStr.trim() !== "";
    if (hasLat !== hasLng) {
      setError(
        "Latitude dan Longitude harus diisi keduanya atau dikosongkan keduanya."
      );
      return;
    }

    setSaving(true);
    try {
      const url = isEdit
        ? `/api/pelatihan/lokasi-pelatihan/${initialData!.id}`
        : "/api/pelatihan/lokasi-pelatihan";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          namaLokasi: namaLokasi.trim(),
          provinsiId,
          provinsiNama,
          kabupatenId,
          kabupatenNama,
          alamatLengkap: alamatLengkap.trim() || null,
          latitude: hasLat ? Number(latitudeStr) : null,
          longitude: hasLng ? Number(longitudeStr) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message || "Gagal menyimpan lokasi pelatihan.");
        return;
      }
      onSaved();
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan lokasi pelatihan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {readOnly
                  ? "Detail Lokasi Pelatihan"
                  : isEdit
                    ? "Edit Lokasi Pelatihan"
                    : "Tambah Lokasi Pelatihan"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Data lokasi internal untuk penempatan program pelatihan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-6 py-5"
        >
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nama Lokasi <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={namaLokasi}
              disabled={readOnly}
              onChange={(e) => setNamaLokasi(e.target.value)}
              placeholder="Contoh: BPVP Banda Aceh / BLK Aceh Besar"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Provinsi <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={provinsiOptions}
                value={provinsiId}
                onChange={handleProvinsiChange}
                placeholder={
                  loadingProvinsi ? "Memuat provinsi..." : "Pilih provinsi"
                }
                disabled={readOnly || loadingProvinsi}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kabupaten / Kota <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={kabupatenOptions}
                value={kabupatenId}
                onChange={handleKabupatenChange}
                placeholder={
                  !provinsiId
                    ? "Pilih provinsi terlebih dahulu"
                    : loadingKabupaten
                      ? "Memuat kabupaten/kota..."
                      : "Pilih kabupaten / kota"
                }
                disabled={readOnly || !provinsiId || loadingKabupaten}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Alamat Lengkap{" "}
              <span className="font-normal text-slate-400">(Opsional)</span>
            </label>
            <textarea
              rows={2}
              value={alamatLengkap}
              disabled={readOnly}
              onChange={(e) => setAlamatLengkap(e.target.value)}
              placeholder="Jalan, nomor gedung, kecamatan, atau patokan lokasi..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
            />
          </div>

          {/* Koordinat Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Titik Koordinat{" "}
                  <span className="font-normal text-slate-400">(Opsional)</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {GOOGLE_MAPS_API_KEY
                    ? "Klik peta atau geser pin marker untuk menentukan koordinat."
                    : "Isi koordinat secara manual atau pasang API Key Google Maps untuk peta interaktif."}
                </p>
              </div>
              {!readOnly && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUseDefaultPoint}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Crosshair className="h-3 w-3" />
                    Banda Aceh
                  </button>
                  {(latitudeStr || longitudeStr) && (
                    <button
                      type="button"
                      onClick={handleClearCoords}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={latitudeStr}
                  disabled={readOnly}
                  onChange={(e) => setLatitudeStr(e.target.value)}
                  placeholder="Contoh: 5.548300"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={longitudeStr}
                  disabled={readOnly}
                  onChange={(e) => setLongitudeStr(e.target.value)}
                  placeholder="Contoh: 95.323800"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                />
              </div>
            </div>

            {GOOGLE_MAPS_API_KEY ? (
              mapsError ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-rose-300 bg-rose-50/60 p-4 text-center text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                  {mapsError}
                </div>
              ) : (
                <div
                  ref={mapContainerRef}
                  className="h-56 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
                />
              )
            ) : (
              <div className="flex h-32 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/70 p-4 text-center dark:border-slate-700 dark:bg-slate-900/40">
                <MapPin className="h-5 w-5 text-slate-400" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Peta interaktif siap digunakan setelah API Key Google Maps
                  ditambahkan.
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Setel{" "}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] dark:bg-slate-800">
                    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
                  </code>{" "}
                  pada file <code className="text-[10px]">.env</code> untuk
                  menggeser pin langsung di peta.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {readOnly ? "Tutup" : "Batal"}
            </button>
            {!readOnly && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60"
              >
                {saving
                  ? "Menyimpan..."
                  : isEdit
                    ? "Simpan Perubahan"
                    : "Simpan Lokasi"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
