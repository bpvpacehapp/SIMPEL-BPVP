export interface HariLiburItem {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: string;
  isNationalHoliday: boolean;
  isJointHoliday: boolean;
  year: number;
}

export interface FetchHariLiburResult {
  data: HariLiburItem[];
  total: number;
  year: number | string;
}

export async function fetchSimpegHariLibur(
  year?: number | string | null
): Promise<FetchHariLiburResult> {
  const baseUrl = (process.env.SIMPEG_API_URL || "").replace(/\/+$/, "");
  const apiKey = process.env.SIMPEG_API_KEY || "";

  if (!baseUrl || !apiKey) {
    throw new Error(
      "Konfigurasi koneksi ke layanan hari libur SIMPEG belum tersedia."
    );
  }

  const qs = new URLSearchParams();
  if (year !== undefined && year !== null && String(year).trim() !== "") {
    qs.set("year", String(year).trim());
  }

  const query = qs.toString();
  const url = `${baseUrl}/api/v1/integrasi/hari-libur${query ? `?${query}` : ""}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`HTTP status ${res.status}`);
  }

  const json = (await res.json()) as {
    success?: boolean;
    total?: number;
    year?: number | string;
    data?: HariLiburItem[];
  };

  if (!json || !json.success || !Array.isArray(json.data)) {
    throw new Error("Respons data hari libur tidak valid.");
  }

  return {
    data: json.data,
    total: json.total ?? json.data.length,
    year: json.year ?? (year || "ALL"),
  };
}
