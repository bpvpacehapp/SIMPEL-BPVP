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
      action?: "restore";
      tglMulaiPelatihan?: string | null;
      sabtuMasuk?: boolean | null;
      lokasiPelatihanId?: string | null;
      sisnakerTrainingId?: string | null;
      customMasukDates?: string[];
      customLiburDates?: string[];
      customOnlineDates?: string[];
      customOfflineDates?: string[];
      instrukturs?: Array<{
        source: "SIMPEG" | "OUTSOURCING";
        refId: string;
        peran: "UTAMA" | "PENGGANTI";
      }>;
    };

    if (body.action === "restore") {
      if (session.user.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          {
            message:
              "Hanya Super Admin yang dapat memulihkan program paket pelatihan yang telah dihapus.",
          },
          { status: 403 }
        );
      }

      if (!existing.deletedAt) {
        return NextResponse.json(
          { message: "Program paket pelatihan ini masih aktif." },
          { status: 400 }
        );
      }

      const restored = await prisma.paketPelatihanProgram.update({
        where: { id: linkId },
        data: { deletedAt: null },
        include: {
          program: { select: { title: true, version: true } },
        },
      });

      await catatLogAktivitas({
        userId: session.user.id,
        userName: session.user.nama,
        aksi: "RESTORE_PROGRAM_PAKET_PELATIHAN",
        modul: "PELATIHAN_PAKET",
        detail: `Memulihkan program "${restored.program.title}" (v${restored.program.version}) pada paket "${existing.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${existing.paketPelatihan.batch} (${existing.paketPelatihan.tahun})".`,
        dataSebelum: { id: existing.id, deletedAt: existing.deletedAt },
        dataSesudah: { id: restored.id, deletedAt: null },
        ipAddress: extractClientIp(req.headers),
      });

      return NextResponse.json({
        success: true,
        data: restored,
        message: `Program "${restored.program.title}" berhasil dipulihkan ke batch.`,
      });
    }

    if (existing.deletedAt) {
      return NextResponse.json(
        {
          message:
            "Program yang sudah dihapus tidak dapat diubah sebelum dipulihkan oleh Super Admin.",
        },
        { status: 400 }
      );
    }

    const hasLokasiPayload = body.lokasiPelatihanId !== undefined;
    const lokasiPelatihanId = body.lokasiPelatihanId?.trim() || null;
    if (hasLokasiPayload && lokasiPelatihanId) {
      const lokasiExists = await prisma.lokasiPelatihan.findFirst({
        where: { id: lokasiPelatihanId, deletedAt: null },
        select: { id: true },
      });
      if (!lokasiExists) {
        return NextResponse.json(
          { message: "Lokasi pelatihan tidak ditemukan atau sudah dihapus." },
          { status: 400 }
        );
      }
    }

    const hasSisnakerPayload = body.sisnakerTrainingId !== undefined;
    const sisnakerTrainingId = body.sisnakerTrainingId?.trim() || null;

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
    const customOnlineDates = normalizeDates(body.customOnlineDates).filter(
      (d) => !liburSet.has(d)
    );
    const onlineSet = new Set(customOnlineDates);
    const customOfflineDates = normalizeDates(body.customOfflineDates).filter(
      (d) => !liburSet.has(d) && !onlineSet.has(d)
    );
    const parsedSabtuMasuk =
      typeof body.sabtuMasuk === "boolean" ? body.sabtuMasuk : null;

    const hasInstruktursPayload = Array.isArray(body.instrukturs);
    const normalizedInstrukturs: Array<{
      source: "SIMPEG" | "OUTSOURCING";
      refId: string;
      peran: "UTAMA" | "PENGGANTI";
    }> = [];

    if (hasInstruktursPayload) {
      const seen = new Set<string>();
      for (const item of body.instrukturs || []) {
        const src = item?.source === "OUTSOURCING" ? "OUTSOURCING" : "SIMPEG";
        const refId = item?.refId?.trim() || "";
        if (!refId) continue;
        const key = `${src}:${refId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        normalizedInstrukturs.push({
          source: src,
          refId,
          peran: item?.peran === "UTAMA" ? "UTAMA" : "PENGGANTI",
        });
      }

      if (normalizedInstrukturs.length > 0) {
        let utamaIndex = normalizedInstrukturs.findIndex(
          (i) => i.peran === "UTAMA"
        );
        if (utamaIndex < 0) utamaIndex = 0;
        normalizedInstrukturs.forEach((item, idx) => {
          item.peran = idx === utamaIndex ? "UTAMA" : "PENGGANTI";
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.paketPelatihanProgram.update({
        where: { id: linkId },
        data: {
          tglMulaiPelatihan: parsedDate,
          sabtuMasuk: parsedSabtuMasuk,
          ...(hasLokasiPayload ? { lokasiPelatihanId } : {}),
          ...(hasSisnakerPayload ? { sisnakerTrainingId } : {}),
          customMasukDates,
          customLiburDates,
          customOnlineDates,
          customOfflineDates,
        },
      });

      if (hasInstruktursPayload) {
        await tx.paketPelatihanProgramInstruktur.deleteMany({
          where: { paketPelatihanProgramId: linkId },
        });
        if (normalizedInstrukturs.length > 0) {
          await tx.paketPelatihanProgramInstruktur.createMany({
            data: normalizedInstrukturs.map((item) => ({
              paketPelatihanProgramId: linkId,
              source: item.source,
              peran: item.peran,
              userId: item.source === "SIMPEG" ? item.refId : null,
              outsourcingId: item.source === "OUTSOURCING" ? item.refId : null,
            })),
          });
        }
      }

      return tx.paketPelatihanProgram.findUniqueOrThrow({
        where: { id: linkId },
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
          lokasiPelatihan: {
            select: {
              id: true,
              namaLokasi: true,
            },
          },
          instrukturs: {
            include: {
              user: {
                select: {
                  id: true,
                  nama: true,
                  nip: true,
                  jabatan: true,
                  unitKerja: true,
                },
              },
              outsourcing: {
                select: {
                  id: true,
                  namaLengkap: true,
                  nik: true,
                  asalInstansi: true,
                },
              },
            },
            orderBy: [{ peran: "asc" }, { createdAt: "asc" }],
          },
        },
      });
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UBAH_JADWAL_PROGRAM_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Mengubah jadwal & instruktur program "${existing.program.title}" (v${existing.program.version}) pada paket "${existing.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${existing.paketPelatihan.batch} (${existing.paketPelatihan.tahun})": mulai ${parsedDate ? parsedDate.toISOString().slice(0, 10) : "Default Paket"}, masuk khusus (${customMasukDates.length}), libur khusus (${customLiburDates.length}), instruktur (${updated.instrukturs.length}).`,
      dataSebelum: existing,
      dataSesudah: updated,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Jadwal & instruktur program "${existing.program.title}" berhasil diperbarui.`,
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

  if (!existing || existing.deletedAt) {
    return NextResponse.json(
      { message: "Data program pada batch tidak ditemukan atau sudah dihapus." },
      { status: 404 }
    );
  }

  const deleted = await prisma.paketPelatihanProgram.update({
    where: { id: linkId },
    data: { deletedAt: new Date() },
  });

  await catatLogAktivitas({
    userId: session.user.id,
    userName: session.user.nama,
    aksi: "HAPUS_PROGRAM_PAKET_PELATIHAN",
    modul: "PELATIHAN_PAKET",
    detail: `Menghapus (soft delete) program "${existing.program.title}" (v${existing.program.version}) dari paket "${existing.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${existing.paketPelatihan.batch} (${existing.paketPelatihan.tahun})".`,
    dataSebelum: existing,
    dataSesudah: { id: deleted.id, deletedAt: deleted.deletedAt },
    ipAddress: extractClientIp(req.headers),
  });

  return NextResponse.json({
    success: true,
    message: `Program "${existing.program.title}" berhasil dihapus dari batch.`,
  });
}
