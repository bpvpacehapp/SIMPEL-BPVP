import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.paket_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menghapus program dari Paket Pelatihan." },
      { status: 403 }
    );
  }

  const { id, linkId } = await context.params;

  const existing = await prisma.paketPelatihanProgram.findFirst({
    where: {
      id: linkId,
      paketPelatihanId: id,
    },
    include: {
      program: {
        select: { title: true, version: true },
      },
      paketPelatihan: {
        include: { jenisPelatihan: true },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { message: "Data program pada batch tidak ditemukan." },
      { status: 404 }
    );
  }

  await prisma.paketPelatihanProgram.delete({
    where: { id: linkId },
  });

  await catatLogAktivitas({
    userId: session.user.id,
    userName: session.user.nama,
    aksi: "HAPUS_PROGRAM_PAKET_PELATIHAN",
    modul: "PELATIHAN_PAKET",
    detail: `Menghapus program "${existing.program.title}" (v${existing.program.version}) dari paket "${existing.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${existing.paketPelatihan.batch} (${existing.paketPelatihan.tahun})".`,
    dataSebelum: existing,
    ipAddress: extractClientIp(req.headers),
  });

  return NextResponse.json({
    success: true,
    message: `Program "${existing.program.title}" berhasil dihapus dari batch.`,
  });
}
