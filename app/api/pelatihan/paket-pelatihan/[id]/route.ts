import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";

export async function PATCH(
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
    "pelatihan.paket_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengubah Paket Pelatihan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.paketPelatihan.findUnique({
    where: { id },
    include: { jenisPelatihan: true },
  });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Paket Pelatihan tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const body = await req.json();
    const ipAddress = extractClientIp(req.headers);

    if (body.action === "restore") {
      if (session.user.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          {
            message:
              "Hanya Super Admin yang dapat memulihkan Paket Pelatihan yang telah dihapus.",
          },
          { status: 403 }
        );
      }

      const restored = await prisma.paketPelatihan.update({
        where: { id },
        data: { deletedAt: null },
        include: { jenisPelatihan: true },
      });

      await catatLogAktivitas({
        userId: session.user.id,
        userName: session.user.nama,
        aksi: "RESTORE_PAKET_PELATIHAN",
        modul: "PELATIHAN_PAKET",
        detail: `Memulihkan paket pelatihan "${restored.jenisPelatihan.jenisPelatihan} - Batch ${restored.batch} (${restored.tahun})".`,
        dataSebelum: existing,
        dataSesudah: restored,
        ipAddress,
      });

      return NextResponse.json({
        success: true,
        data: restored,
        message: `Paket pelatihan "${restored.jenisPelatihan.jenisPelatihan} - Batch ${restored.batch}" berhasil dipulihkan.`,
      });
    }

    const {
      jenisPelatihanId,
      tahun,
      tglMulaiPendaftaran,
      tglAkhirPendaftaran,
      jenisTes = "TERPISAH",
      tglMulaiTesTulis,
      tglAkhirTesTulis,
      tglMulaiTesWawancara,
      tglAkhirTesWawancara,
      tglPengumuman,
      tglMulaiDaftarUlang,
      tglAkhirDaftarUlang,
      tglMulaiPelatihan,
      jamPelatihanPerHari = 8,
      sabtuMasuk = false,
      membutuhkanAssesment = false,
      assesmentWajib = false,
    } = body;

    const targetJenisId = jenisPelatihanId || existing.jenisPelatihanId;
    const jenis = await prisma.jenisPelatihan.findUnique({
      where: { id: targetJenisId },
    });
    if (!jenis || jenis.deletedAt) {
      return NextResponse.json(
        { message: "Jenis Pelatihan yang dipilih tidak valid atau sudah dihapus." },
        { status: 400 }
      );
    }

    const parsedTahun = Number(tahun) || existing.tahun;
    const parsedBatch = existing.batch; // Batch tidak dapat diubah saat edit
    const parsedJam = Math.max(1, Number(jamPelatihanPerHari) || 8);

    // Tanggal tes logic (Tulis dan Wawancara terpisah)
    let tulisMulai: Date | null = tglMulaiTesTulis ? new Date(tglMulaiTesTulis) : null;
    let tulisAkhir: Date | null = tglAkhirTesTulis ? new Date(tglAkhirTesTulis) : null;
    let wawancaraMulai: Date | null = tglMulaiTesWawancara ? new Date(tglMulaiTesWawancara) : null;
    let wawancaraAkhir: Date | null = tglAkhirTesWawancara ? new Date(tglAkhirTesWawancara) : null;

    if (jenisTes === "TULIS") {
      wawancaraMulai = null;
      wawancaraAkhir = null;
    } else if (jenisTes === "WAWANCARA") {
      tulisMulai = null;
      tulisAkhir = null;
    }

    const updated = await prisma.paketPelatihan.update({
      where: { id },
      data: {
        jenisPelatihanId: targetJenisId,
        tahun: parsedTahun,
        batch: parsedBatch,
        tglMulaiPendaftaran: tglMulaiPendaftaran ? new Date(tglMulaiPendaftaran) : existing.tglMulaiPendaftaran,
        tglAkhirPendaftaran: tglAkhirPendaftaran ? new Date(tglAkhirPendaftaran) : existing.tglAkhirPendaftaran,
        jenisTes,
        tesSekaligus: false,
        tglMulaiTesTulis: tulisMulai,
        tglAkhirTesTulis: tulisAkhir,
        tglMulaiTesWawancara: wawancaraMulai,
        tglAkhirTesWawancara: wawancaraAkhir,
        tglPengumuman: tglPengumuman ? new Date(tglPengumuman) : existing.tglPengumuman,
        tglMulaiDaftarUlang: tglMulaiDaftarUlang ? new Date(tglMulaiDaftarUlang) : existing.tglMulaiDaftarUlang,
        tglAkhirDaftarUlang: tglAkhirDaftarUlang ? new Date(tglAkhirDaftarUlang) : existing.tglAkhirDaftarUlang,
        tglMulaiPelatihan: tglMulaiPelatihan ? new Date(tglMulaiPelatihan) : existing.tglMulaiPelatihan,
        jamPelatihanPerHari: parsedJam,
        sabtuMasuk: Boolean(sabtuMasuk),
        membutuhkanAssesment: Boolean(membutuhkanAssesment),
        assesmentWajib: Boolean(membutuhkanAssesment) && Boolean(assesmentWajib),
      },
      include: {
        jenisPelatihan: {
          select: {
            id: true,
            jenisPelatihan: true,
          },
        },
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UPDATE_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Memperbarui paket pelatihan "${jenis.jenisPelatihan} - Batch ${parsedBatch} (${parsedTahun})".`,
      dataSebelum: existing,
      dataSesudah: updated,
      ipAddress,
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Paket Pelatihan "${jenis.jenisPelatihan} - Batch ${parsedBatch}" berhasil diperbarui.`,
    });
  } catch (error) {
    console.error("[API PAKET PELATIHAN PATCH] Error:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui Paket Pelatihan." },
      { status: 500 }
    );
  }
}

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
    "pelatihan.paket_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menghapus Paket Pelatihan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.paketPelatihan.findUnique({
    where: { id },
    include: { jenisPelatihan: true },
  });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Paket Pelatihan tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const softDeleted = await prisma.paketPelatihan.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: { jenisPelatihan: true },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "SOFT_DELETE_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Menghapus sementara paket pelatihan "${existing.jenisPelatihan.jenisPelatihan} - Batch ${existing.batch} (${existing.tahun})".`,
      dataSebelum: existing,
      dataSesudah: softDeleted,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: softDeleted,
      message: `Paket Pelatihan "${existing.jenisPelatihan.jenisPelatihan} - Batch ${existing.batch}" berhasil dihapus sementara.`,
    });
  } catch (error) {
    console.error("[API PAKET PELATIHAN DELETE] Error:", error);
    return NextResponse.json(
      { message: "Gagal menghapus Paket Pelatihan." },
      { status: 500 }
    );
  }
}
