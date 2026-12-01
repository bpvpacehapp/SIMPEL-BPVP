import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { toExternalApiFriendlyMessage } from "@/lib/error-messages";
import { fetchSimpegHariLibur } from "@/lib/hari-libur";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const yearParam = sp.get("year") ?? sp.get("tahun") ?? "";

  try {
    const result = await fetchSimpegHariLibur(yearParam || null);
    return NextResponse.json({
      success: true,
      total: result.total,
      year: result.year,
      data: result.data,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("belum tersedia")) {
      return NextResponse.json(
        { success: false, message: msg },
        { status: 500 }
      );
    }
    console.error("[API HARI LIBUR] Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: toExternalApiFriendlyMessage(
          error,
          "layanan data hari libur SIMPEG"
        ),
      },
      { status: 502 }
    );
  }
}
