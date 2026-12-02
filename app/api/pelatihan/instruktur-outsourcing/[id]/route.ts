import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { toUserFriendlyMessage } from "@/lib/error-messages";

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
    "pelatihan.instruktur_outsourcing"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengubah Instruktur Outsourcing." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.instrukturOutsourcing.findUnique({
    where: { id },
  });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Instruktur Outsourcing tidak ditemukan." },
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
              "Hanya Super Admin yang dapat memulihkan data Instruktur Outsourcing yang telah dihapus.",
          },
          { status: 403 }
        );
      }

      const dupNik = await prisma.instrukturOutsourcing.findFirst({
        where: {
          id: { not: id },
          nik: existing.nik,
          deletedAt: null,
        },
      });
      if (dupNik) {
        return NextResponse.json(
          {
            message: `Tidak dapat memulihkan karena NIK ${existing.nik} sudah digunakan oleh instruktur aktif "${dupNik.namaLengkap}".`,
          },
          { status: 409 }
        );
      }

      const restored = await prisma.instrukturOutsourcing.update({
        where: { id },
        data: { deletedAt: null },
      });

      await catatLogAktivitas({
        userId: session.user.id,
        userName: session.user.nama,
        aksi: "RESTORE_INSTRUKTUR_OUTSOURCING",
        modul: "PELATIHAN_INSTRUKTUR",
        detail: `Memulihkan instruktur outsourcing "${restored.namaLengkap}".`,
        dataSebelum: { id: existing.id, deletedAt: existing.deletedAt },
        dataSesudah: { id: restored.id, deletedAt: null },
        ipAddress,
      });

      return NextResponse.json({
        success: true,
        data: restored,
        message: `Instruktur "${restored.namaLengkap}" berhasil dipulihkan.`,
      });
    }

    const {
      fotoProfil,
      namaLengkap,
      nik,
      jenisKelamin,
      tanggalLahir,
      tempatLahir,
      agama,
      statusPerkawinan,
      pendidikanTerakhir,
      noHp,
      email,
      asalInstansi,
      alamatInstansi,
      provinsiId,
      provinsiNama,
      kabupatenId,
      kabupatenNama,
      kecamatanId,
      kecamatanNama,
      desaId,
      desaNama,
      alamatDetail,
    } = body;

    const cleanNama = String(namaLengkap || existing.namaLengkap).trim();
    const cleanNik = String(nik || existing.nik).replace(/\D/g, "");
    const cleanEmail = String(email || existing.email).trim().toLowerCase();
    const cleanNoHp = String(noHp || existing.noHp).trim();

    if (!cleanNama) {
      return NextResponse.json(
        { message: "Nama Lengkap & Gelar wajib diisi." },
        { status: 400 }
      );
    }
    if (cleanNik.length !== 16) {
      return NextResponse.json(
        { message: "NIK wajib terdiri dari 16 digit angka." },
        { status: 400 }
      );
    }

    const dupNik = await prisma.instrukturOutsourcing.findFirst({
      where: {
        id: { not: id },
        nik: cleanNik,
        deletedAt: null,
      },
    });
    if (dupNik) {
      return NextResponse.json(
        {
          message: `NIK ${cleanNik} sudah terdaftar atas nama "${dupNik.namaLengkap}".`,
        },
        { status: 409 }
      );
    }

    let safeFoto = existing.fotoProfil;
    if (fotoProfil === null) {
      safeFoto = null;
    } else if (typeof fotoProfil === "string" && fotoProfil.trim()) {
      if (!fotoProfil.startsWith("data:image/")) {
        return NextResponse.json(
          { message: "Format foto profil tidak valid." },
          { status: 400 }
        );
      }
      if (fotoProfil.length > 2_800_000) {
        return NextResponse.json(
          { message: "Ukuran foto profil terlalu besar setelah kompresi." },
          { status: 400 }
        );
      }
      safeFoto = fotoProfil;
    }

    const updated = await prisma.instrukturOutsourcing.update({
      where: { id },
      data: {
        fotoProfil: safeFoto,
        namaLengkap: cleanNama,
        nik: cleanNik,
        jenisKelamin: jenisKelamin || existing.jenisKelamin,
        tanggalLahir: tanggalLahir
          ? new Date(tanggalLahir)
          : existing.tanggalLahir,
        tempatLahir: String(tempatLahir || existing.tempatLahir).trim(),
        agama: agama || existing.agama,
        statusPerkawinan: statusPerkawinan || existing.statusPerkawinan,
        pendidikanTerakhir: pendidikanTerakhir || existing.pendidikanTerakhir,
        noHp: cleanNoHp,
        email: cleanEmail,
        asalInstansi: String(asalInstansi ?? existing.asalInstansi).trim(),
        alamatInstansi: String(
          alamatInstansi ?? existing.alamatInstansi
        ).trim(),
        provinsiId: provinsiId || existing.provinsiId,
        provinsiNama: provinsiNama || existing.provinsiNama,
        kabupatenId: kabupatenId || existing.kabupatenId,
        kabupatenNama: kabupatenNama || existing.kabupatenNama,
        kecamatanId: kecamatanId || existing.kecamatanId,
        kecamatanNama: kecamatanNama || existing.kecamatanNama,
        desaId: desaId || existing.desaId,
        desaNama: desaNama || existing.desaNama,
        alamatDetail: String(alamatDetail || existing.alamatDetail).trim(),
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UPDATE_INSTRUKTUR_OUTSOURCING",
      modul: "PELATIHAN_INSTRUKTUR",
      detail: `Memperbarui data instruktur outsourcing "${updated.namaLengkap}" (NIK: ${updated.nik}).`,
      dataSebelum: { id: existing.id, namaLengkap: existing.namaLengkap, nik: existing.nik },
      dataSesudah: { id: updated.id, namaLengkap: updated.namaLengkap, nik: updated.nik },
      ipAddress,
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Data instruktur "${updated.namaLengkap}" berhasil diperbarui.`,
    });
  } catch (error) {
    console.error("[API INSTRUKTUR OUTSOURCING PATCH] Error:", error);
    return NextResponse.json(
      {
        message: toUserFriendlyMessage(
          error,
          "Gagal memperbarui data Instruktur Outsourcing."
        ),
      },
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
    "pelatihan.instruktur_outsourcing"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menghapus Instruktur Outsourcing." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.instrukturOutsourcing.findUnique({
    where: { id },
  });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Instruktur Outsourcing tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const softDeleted = await prisma.instrukturOutsourcing.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "SOFT_DELETE_INSTRUKTUR_OUTSOURCING",
      modul: "PELATIHAN_INSTRUKTUR",
      detail: `Menghapus sementara instruktur outsourcing "${existing.namaLengkap}" (NIK: ${existing.nik}).`,
      dataSebelum: { id: existing.id, deletedAt: existing.deletedAt },
      dataSesudah: { id: softDeleted.id, deletedAt: softDeleted.deletedAt },
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: softDeleted,
      message: `Instruktur "${existing.namaLengkap}" berhasil dihapus sementara.`,
    });
  } catch (error) {
    console.error("[API INSTRUKTUR OUTSOURCING DELETE] Error:", error);
    return NextResponse.json(
      {
        message: toUserFriendlyMessage(
          error,
          "Gagal menghapus Instruktur Outsourcing."
        ),
      },
      { status: 500 }
    );
  }
}
