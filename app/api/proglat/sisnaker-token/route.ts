import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canUserAccessAnyProglat } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import {
  getSisnakerTokenStatus,
  saveSisnakerToken,
} from "@/lib/sisnaker-token";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessAnyProglat(
    session.user.id,
    session.user.role
  );
  if (!allowed) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const status = await getSisnakerTokenStatus();
  return NextResponse.json({
    success: true,
    ...status,
  });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessAnyProglat(
    session.user.id,
    session.user.role
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengatur token SISNAKER." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { token?: string };
    const rawToken = String(body.token || "")
      .replace(/^Bearer\s+/i, "")
      .trim();

    if (!rawToken || rawToken.length < 20) {
      return NextResponse.json(
        { message: "Bearer Token SISNAKER tidak valid atau terlalu pendek." },
        { status: 400 }
      );
    }

    const saved = await saveSisnakerToken(rawToken, session.user.id);

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UPDATE_TOKEN_SISNAKER",
      modul: "ADMINISTRASI_PROGLAT",
      detail: "Memperbarui Bearer Token API SISNAKER Kemnaker (terenkripsi).",
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      hasToken: true,
      updatedAt: saved.updatedAt,
      message: "Bearer Token SISNAKER berhasil disimpan dengan aman.",
    });
  } catch (error) {
    console.error("[PUT PROGLAT SISNAKER TOKEN] Error:", error);
    return NextResponse.json(
      { message: "Gagal menyimpan Bearer Token SISNAKER." },
      { status: 500 }
    );
  }
}
