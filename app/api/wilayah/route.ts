import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { toExternalApiFriendlyMessage } from "@/lib/error-messages";

const VALID_KATEGORI = new Set([
  "PROVINSI",
  "KABUPATEN_KOTA",
  "KECAMATAN",
  "DESA_KELURAHAN",
]);

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const rawKategori = (sp.get("kategori") || "PROVINSI").trim().toUpperCase();
  const kategori = VALID_KATEGORI.has(rawKategori) ? rawKategori : "PROVINSI";
  const parentId = sp.get("parentId")?.trim() || "";

  const baseUrl = (process.env.SIMPEG_API_URL || "").replace(/\/+$/, "");
  const apiKey = process.env.SIMPEG_API_KEY || "";

  if (!baseUrl || !apiKey) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Konfigurasi koneksi ke layanan data wilayah SIMPEG belum tersedia.",
      },
      { status: 500 }
    );
  }

  try {
    const qs = new URLSearchParams({ kategori });
    if (parentId) qs.set("parentId", parentId);

    const url = `${baseUrl}/api/v1/integrasi/wilayah?${qs.toString()}`;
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

    const json = await res.json();
    if (!json || !json.success || !Array.isArray(json.data)) {
      throw new Error("Respons data wilayah tidak valid");
    }

    return NextResponse.json({
      success: true,
      count: json.count ?? json.data.length,
      kategori: json.kategori || kategori,
      parentId: json.parentId ?? (parentId || null),
      data: json.data,
    });
  } catch (error) {
    console.error("[API WILAYAH] Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: toExternalApiFriendlyMessage(
          error,
          "layanan data wilayah SIMPEG"
        ),
      },
      { status: 502 }
    );
  }
}
