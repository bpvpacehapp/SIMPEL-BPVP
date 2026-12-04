import { NextRequest, NextResponse } from "next/server";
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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = verifyExternalApiKey(req);
  if (authError) return authError;

  try {
    const { id } = await context.params;
    const paket = await prisma.paketPelatihan.findFirst({
      where: {
        id,
        deletedAt: null,
        jenisPelatihan: { deletedAt: null },
      },
      include: paketPublicInclude,
    });

    if (!paket) {
      return NextResponse.json(
        {
          success: false,
          message: "Paket pelatihan tidak ditemukan atau sudah tidak aktif.",
        },
        { status: 404, headers: PUBLIC_API_CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: serializePublicPaket(paket),
      },
      { headers: PUBLIC_API_CORS_HEADERS }
    );
  } catch (error) {
    console.error("[PUBLIC PAKET PELATIHAN DETAIL GET] Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil detail paket pelatihan.",
      },
      { status: 500, headers: PUBLIC_API_CORS_HEADERS }
    );
  }
}
