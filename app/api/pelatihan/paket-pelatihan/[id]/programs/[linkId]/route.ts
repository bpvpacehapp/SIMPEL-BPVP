import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { toDateOnlyString } from "@/lib/training-schedule";

export async function PATCH(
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
      {
        message:
          "Anda tidak memiliki izin mengubah jadwal program pada Paket Pelatihan.",
      },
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

  try {
    const body = (await req.json()) as {
      tglMulaiPelatihan?: string | null;
      customMasukDates?: string[];
      customLiburDates?: string[];
    };

    let parsedDate: Date | null = null;
    if (body.tglMulaiPelatihan && body.tglMulaiPelatihan.trim() !== "") {
      const dateOnly = toDateOnlyString(body.tglMulaiPelatihan);
      if (!dateOnly) {
        return NextResponse.json(
          { message: "Format tanggal mulai program tidak valid." },
          { status: 400 }
        );
      }
      parsedDate = new Date(`${dateOnly}T00:00:00.000Z`);
    }

    const normalizeDates = (arr?: string[]) =>
      Array.from(
        new Set(
          (Array.isArray(arr) ? arr : [])
            .map((d) => toDateOnlyString(d))
            .filter((d): d is string => Boolean(d))
        )
      ).sort();

    const customLiburDates = normalizeDates(body.customLiburDates);
    const liburSet = new Set(customLiburDates);
    const customMasukDates = normalizeDates(body.customMasukDates).filter(
      (d) => !liburSet.has(d)
    );

    const updated = await prisma.paketPelatihanProgram.update({
      where: { id: linkId },
      data: {
        tglMulaiPelatihan: parsedDate,
        customMasukDates,
        customLiburDates,
      },
      include: {
        program: {
          select: {
            id: true,
            code: true,
            title: true,
            version: true,
            totalModules: true,
            totalDuration: true,
            type: true,
            vocationalName: true,
            publishedAt: true,
          },
        },
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UBAH_JADWAL_PROGRAM_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Mengubah jadwal program "${existing.program.title}" (v${existing.program.version}) pada paket "${existing.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${existing.paketPelatihan.batch} (${existing.paketPelatihan.tahun})": mulai ${parsedDate ? parsedDate.toISOString().slice(0, 10) : "Default Paket"}, masuk khusus (${customMasukDates.length}), libur khusus (${customLiburDates.length}).`,
      dataSebelum: existing,
      dataSesudah: updated,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: parsedDate
        ? `Tanggal mulai program "${existing.program.title}" berhasil diperbarui.`
        : `Tanggal mulai program "${existing.program.title}" dikembalikan ke default paket.`,
    });
  } catch (error) {
    console.error("[PATCH PROGRAM JADWAL] Error:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui jadwal mulai program." },
      { status: 500 }
    );
  }
}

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
