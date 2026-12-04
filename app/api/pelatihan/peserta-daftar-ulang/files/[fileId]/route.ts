import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canUserAccessMenu } from "@/lib/rbac";
import { fetchDaftarUlangFileResponse } from "@/lib/daftar-ulang-api";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed) {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengunduh berkas peserta." },
      { status: 403 }
    );
  }

  try {
    const { fileId } = await context.params;
    const upstream = await fetchDaftarUlangFileResponse(fileId);

    if (!upstream.ok) {
      return NextResponse.json(
        {
          message:
            upstream.status === 404
              ? "Berkas peserta tidak ditemukan."
              : `Gagal mengambil berkas dari server Daftar Ulang (HTTP ${upstream.status}).`,
        },
        { status: upstream.status }
      );
    }

    const bytes = await upstream.arrayBuffer();
    const contentType =
      upstream.headers.get("content-type") || "application/pdf";
    const contentDisposition =
      upstream.headers.get("content-disposition") || "inline";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": contentDisposition,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (error) {
    console.error("[PROXY FILE DAFTAR ULANG] Error:", error);
    return NextResponse.json(
      { message: "Gagal menghubungi server Form Daftar Ulang." },
      { status: 500 }
    );
  }
}
