export interface DaftarUlangFileItem {
  id: string;
  jenis: string;
  namaAsli: string;
  ukuran: number;
  downloadUrl: string;
}

export interface DaftarUlangSubmissionItem {
  id: string;
  paketId: string;
  paketPelatihanProgramId: string;
  namaPaket: string;
  namaProgramLengkap: string;
  namaLokasi: string;
  tglMulaiPelatihan: string | null;
  tglAkhirDaftarUlang: string | null;
  nik: string;
  nama: string;
  tempatLahir: string;
  tanggalLahir: string;
  tanggalLahirIso: string;
  jenisKelamin: string;
  alamatKtp: string;
  pendidikanTerakhir: string;
  provinsiKode: string;
  provinsiNama: string;
  kabupatenKode: string;
  kabupatenNama: string;
  kecamatanKode: string;
  kecamatanNama: string;
  kelurahanKode: string;
  kelurahanNama: string;
  noWhatsapp: string;
  noDarurat: string;
  email: string;
  waktuPersetujuan: string;
  createdAt: string;
  createdAtIso: string;
  files: DaftarUlangFileItem[];
  isSynced?: boolean;
  terverifikasiSisnaker?: boolean;
  sisnakerSyncedAt?: string | null;
  berkasChecklist?: Record<string, boolean>;
  kelengkapanBerkas?: "LENGKAP" | "TIDAK_LENGKAP";
  statusPenerimaan?: "BELUM_DIPUTUSKAN" | "DITERIMA" | "TIDAK_DITERIMA";
  alasanDitolak?: string | null;
  deletedAt?: string | null;
}

export interface DaftarUlangListResponse {
  success: boolean;
  total: number;
  page: number;
  limit: number;
  data: DaftarUlangSubmissionItem[];
  message?: string;
}

export function getDaftarUlangApiConfig() {
  const baseUrl = (
    process.env.DAFTAR_ULANG_API_URL?.trim() || "http://localhost:3005"
  ).replace(/\/+$/, "");
  const apiKey =
    process.env.DAFTAR_ULANG_API_KEY?.trim() ||
    process.env.EXTERNAL_API_KEY?.trim() ||
    "";
  return { baseUrl, apiKey };
}

function buildAuthHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (apiKey) {
    headers["x-api-key"] = apiKey;
  }
  return headers;
}

export async function fetchDaftarUlangPeserta(params: {
  paketId?: string;
  paketPelatihanProgramId?: string;
  nik?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<DaftarUlangListResponse> {
  const { baseUrl, apiKey } = getDaftarUlangApiConfig();
  const qs = new URLSearchParams();
  if (params.paketId) qs.set("paketId", params.paketId);
  if (params.paketPelatihanProgramId) {
    qs.set("paketPelatihanProgramId", params.paketPelatihanProgramId);
  }
  if (params.nik) qs.set("nik", params.nik);
  if (params.q) qs.set("q", params.q);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));

  const res = await fetch(`${baseUrl}/api/public/peserta?${qs.toString()}`, {
    method: "GET",
    headers: buildAuthHeaders(apiKey),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  const json = (await res.json()) as DaftarUlangListResponse;
  if (!res.ok || !json.success) {
    throw new Error(
      json.message || `Gagal menghubungi API Daftar Ulang (HTTP ${res.status}).`
    );
  }
  return json;
}

export async function fetchDaftarUlangFileResponse(
  fileId: string
): Promise<Response> {
  const { baseUrl, apiKey } = getDaftarUlangApiConfig();
  return fetch(
    `${baseUrl}/api/public/peserta/files/${encodeURIComponent(fileId)}`,
    {
      method: "GET",
      headers: buildAuthHeaders(apiKey),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );
}
