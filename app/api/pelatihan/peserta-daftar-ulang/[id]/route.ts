import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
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
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      {
        message:
          "Anda tidak memiliki izin menghapus data Peserta Daftar Ulang.",
      },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const targetId = id?.trim();
    if (!targetId) {
      return NextResponse.json(
        { message: "ID peserta tidak valid." },
        { status: 400 }
      );
    }

    const existing = await prisma.pesertaDaftarUlang.findFirst({
      where: {
        deletedAt: null,
        OR: [{ id: targetId }, { externalId: targetId }],
      },
      select: {
        id: true,
        nama: true,
        nik: true,
      },
    });

    if (!existing) {
      return NextResponse.json(
        { message: "Data peserta belum tersimpan di SIMPEL atau sudah dihapus." },
        { status: 404 }
      );
    }

    await prisma.pesertaDaftarUlang.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "DELETE_PESERTA_DAFTAR_ULANG",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: `Soft delete peserta daftar ulang "${existing.nama}" (NIK: ${existing.nik}).`,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      message: `Data peserta "${existing.nama}" berhasil dihapus (soft delete).`,
    });
  } catch (error) {
    console.error("[DELETE PESERTA DAFTAR ULANG] Error:", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Gagal menghapus data peserta daftar ulang.",
      },
      { status: 500 }
    );
  }
}
