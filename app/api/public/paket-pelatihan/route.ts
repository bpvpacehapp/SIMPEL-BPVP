import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  PUBLIC_API_CORS_HEADERS,
  paketPublicInclude,
  serializePublicPaket,
  verifyExternalApiKey,
} from "@/lib/public-paket-api";

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: PUBLIC_API_CORS_HEADERS,
  });
}

export async function GET(req: NextRequest) {
  const authError = verifyExternalApiKey(req);
  if (authError) return authError;

  try {
    const sp = req.nextUrl.searchParams;
    const tahunParam = sp.get("tahun")?.trim() || "";
    const jenisPelatihanId = sp.get("jenisPelatihanId")?.trim() || "";
    const aktifDaftarUlang = sp.get("aktifDaftarUlang")?.trim() === "true";

    const where: Prisma.PaketPelatihanWhereInput = {
      deletedAt: null,
      jenisPelatihan: { deletedAt: null },
    };

    if (tahunParam && !isNaN(Number(tahunParam))) {
      where.tahun = Number(tahunParam);
    }

    if (jenisPelatihanId) {
      where.jenisPelatihanId = jenisPelatihanId;
    }

    const pakets = await prisma.paketPelatihan.findMany({
      where,
      include: paketPublicInclude,
      orderBy: [{ tahun: "desc" }, { batch: "asc" }, { createdAt: "desc" }],
    });

    const serialized = pakets
      .map(serializePublicPaket)
      .filter((p) => (aktifDaftarUlang ? p.isDaftarUlangAktif : true));

    return NextResponse.json(
      {
        success: true,
        total: serialized.length,
        data: serialized,
      },
      { headers: PUBLIC_API_CORS_HEADERS }
    );
  } catch (error) {
    console.error("[PUBLIC PAKET PELATIHAN GET] Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil data paket pelatihan dan program.",
      },
      { status: 500, headers: PUBLIC_API_CORS_HEADERS }
    );
  }
}
