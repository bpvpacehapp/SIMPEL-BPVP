/**
 * Mengubah pesan error teknis (fetch, network, timeout, Prisma, HTTP 5xx)
 * menjadi pesan yang ramah pengguna dalam Bahasa Indonesia.
 */
export function toUserFriendlyMessage(
  err: unknown,
  fallbackMessage = "Terjadi kendala pada sistem. Silakan coba beberapa saat lagi."
): string {
  if (!err) return fallbackMessage;

  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : "";

  if (!raw) return fallbackMessage;

  const lower = raw.toLowerCase();

  // Gangguan jaringan / koneksi
  if (
    lower.includes("failed to fetch") ||
    lower.includes("fetch failed") ||
    lower.includes("networkerror") ||
    lower.includes("network error") ||
    lower.includes("econnrefused") ||
    lower.includes("econnreset") ||
    lower.includes("enotfound") ||
    lower.includes("etimedout") ||
    lower.includes("aborted") ||
    lower.includes("timeout")
  ) {
    return "Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda atau coba beberapa saat lagi.";
  }

  // Gangguan parsing JSON / respons HTML dari server yang bermasalah (502/503/504)
  if (
    lower.includes("unexpected token") ||
    lower.includes("is not valid json") ||
    lower.includes("unexpected end of json") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("504") ||
    lower.includes("bad gateway") ||
    lower.includes("service unavailable")
  ) {
    return "Layanan server sedang mengalami gangguan atau tidak merespons. Silakan coba beberapa saat lagi.";
  }

  // Error teknis Prisma / Database / Runtime JS
  if (
    lower.includes("prisma") ||
    lower.includes("unique constraint") ||
    lower.includes("foreign key constraint") ||
    lower.includes("invocation") ||
    lower.includes("cannot read properties") ||
    lower.includes("undefined is not") ||
    lower.includes("internal server error")
  ) {
    return fallbackMessage;
  }

  return raw;
}

/**
 * Pesan ramah pengguna khusus untuk gangguan saat mengambil data dari API resmi eksternal (Kemnaker).
 */
export function toExternalApiFriendlyMessage(
  err: unknown,
  serviceName = "web resmi Kemnaker"
): string {
  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : "";
  const lower = raw.toLowerCase();

  if (
    lower.includes("timeout") ||
    lower.includes("aborted") ||
    lower.includes("etimedout")
  ) {
    return `Waktu tunggu koneksi ke ${serviceName} habis. Server resmi mungkin sedang sibuk, silakan coba kembali beberapa saat lagi.`;
  }

  if (
    lower.includes("failed to fetch") ||
    lower.includes("fetch failed") ||
    lower.includes("econn") ||
    lower.includes("enotfound") ||
    lower.includes("502") ||
    lower.includes("503") ||
    lower.includes("504") ||
    lower.includes("status 5") ||
    lower.includes("status 4")
  ) {
    return `Saat ini tidak dapat mengambil data dari ${serviceName} karena layanan eksternal sedang mengalami gangguan atau tidak dapat dijangkau. Silakan coba beberapa saat lagi.`;
  }

  return `Gagal mengambil data dari ${serviceName}. Layanan eksternal sedang mengalami kendala, silakan coba beberapa saat lagi.`;
}

/**
 * Membaca body JSON secara aman agar respons HTML error (mis. 502) tidak memicu error teknis SyntaxError.
 */
export async function safeParseJson<T = Record<string, unknown>>(
  res: Response
): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
