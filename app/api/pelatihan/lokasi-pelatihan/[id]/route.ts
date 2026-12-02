import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { toUserFriendlyMessage } from "@/lib/error-messages";

function parseCoordinate(
  val: unknown,
  min: number,
  max: number,
  label: string
): { value: number | null; error?: string } {
  if (val === undefined || val === null || val === "") {
    return { value: null };
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) {
    return {
      value: null,
      error: `${label} harus berupa angka valid antara ${min} dan ${max}.`,
    };
  }
  return { value: num };
}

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
    "pelatihan.lokasi_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengubah Lokasi Pelatihan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.lokasiPelatihan.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Lokasi Pelatihan tidak ditemukan." },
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
              "Hanya Super Admin yang dapat memulihkan data Lokasi Pelatihan yang telah dihapus.",
          },
          { status: 403 }
        );
      }

      const dup = await prisma.lokasiPelatihan.findFirst({
        where: {
          id: { not: id },
          namaLokasi: { equals: existing.namaLokasi, mode: "insensitive" },
          deletedAt: null,
        },
      });
      if (dup) {
        return NextResponse.json(
          {
            message: `Tidak dapat memulihkan karena nama lokasi "${existing.namaLokasi}" sudah digunakan oleh data aktif.`,
          },
          { status: 409 }
        );
      }

      const restored = await prisma.lokasiPelatihan.update({
        where: { id },
        data: { deletedAt: null },
      });

      await catatLogAktivitas({
        userId: session.user.id,
        userName: session.user.nama,
        aksi: "RESTORE_LOKASI_PELATIHAN",
        modul: "PELATIHAN_LOKASI",
        detail: `Memulihkan lokasi pelatihan "${restored.namaLokasi}".`,
        dataSebelum: { id: existing.id, deletedAt: existing.deletedAt },
        dataSesudah: { id: restored.id, deletedAt: null },
        ipAddress,
      });

      return NextResponse.json({ success: true, data: restored });
    }

    if (existing.deletedAt) {
      return NextResponse.json(
        {
          message:
            "Data Lokasi Pelatihan yang sudah dihapus tidak dapat diubah sebelum dipulihkan oleh Super Admin.",
        },
        { status: 400 }
      );
    }

    const namaLokasi = String(body.namaLokasi || "").trim();
    const provinsiId = String(body.provinsiId || "").trim();
    const provinsiNama = String(body.provinsiNama || "").trim();
    const kabupatenId = String(body.kabupatenId || "").trim();
    const kabupatenNama = String(body.kabupatenNama || "").trim();
    const alamatLengkap = body.alamatLengkap
      ? String(body.alamatLengkap).trim()
      : null;

    if (!namaLokasi) {
      return NextResponse.json(
        { message: "Nama lokasi wajib diisi." },
        { status: 400 }
      );
    }
    if (!provinsiId || !provinsiNama) {
      return NextResponse.json(
        { message: "Provinsi wajib dipilih." },
        { status: 400 }
      );
    }
    if (!kabupatenId || !kabupatenNama) {
      return NextResponse.json(
        { message: "Kabupaten / Kota wajib dipilih." },
        { status: 400 }
      );
    }

    const latParsed = parseCoordinate(body.latitude, -90, 90, "Latitude");
    if (latParsed.error) {
      return NextResponse.json({ message: latParsed.error }, { status: 400 });
    }
    const lngParsed = parseCoordinate(body.longitude, -180, 180, "Longitude");
    if (lngParsed.error) {
      return NextResponse.json({ message: lngParsed.error }, { status: 400 });
    }

    if (
      (latParsed.value !== null && lngParsed.value === null) ||
      (latParsed.value === null && lngParsed.value !== null)
    ) {
      return NextResponse.json(
        { message: "Latitude dan Longitude harus diisi keduanya atau dikosongkan keduanya." },
        { status: 400 }
      );
    }

    const dup = await prisma.lokasiPelatihan.findFirst({
      where: {
        id: { not: id },
        namaLokasi: { equals: namaLokasi, mode: "insensitive" },
        deletedAt: null,
      },
    });
    if (dup) {
      return NextResponse.json(
        { message: `Lokasi pelatihan "${namaLokasi}" sudah terdaftar.` },
        { status: 409 }
      );
    }

    const updated = await prisma.lokasiPelatihan.update({
      where: { id },
      data: {
        namaLokasi,
        provinsiId,
        provinsiNama,
        kabupatenId,
        kabupatenNama,
        alamatLengkap,
        latitude: latParsed.value,
        longitude: lngParsed.value,
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UBAH_LOKASI_PELATIHAN",
      modul: "PELATIHAN_LOKASI",
      detail: `Mengubah lokasi pelatihan "${updated.namaLokasi}".`,
      dataSebelum: existing,
      dataSesudah: updated,
      ipAddress,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err) {
    return NextResponse.json(
      {
        message: toUserFriendlyMessage(
          err,
          "Gagal memperbarui data lokasi pelatihan."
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
    "pelatihan.lokasi_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menghapus Lokasi Pelatihan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = await prisma.lokasiPelatihan.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { message: "Data Lokasi Pelatihan tidak ditemukan." },
      { status: 404 }
    );
  }
  if (existing.deletedAt) {
    return NextResponse.json(
      { message: "Data Lokasi Pelatihan sudah dihapus." },
      { status: 400 }
    );
  }

  const activeUsageCount = await prisma.paketPelatihanProgram.count({
    where: {
      lokasiPelatihanId: id,
      paketPelatihan: { deletedAt: null },
    },
  });
  if (activeUsageCount > 0) {
    return NextResponse.json(
      {
        message: `Lokasi "${existing.namaLokasi}" masih digunakan pada ${activeUsageCount} program paket pelatihan aktif.`,
      },
      { status: 409 }
    );
  }

  const deleted = await prisma.lokasiPelatihan.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await catatLogAktivitas({
    userId: session.user.id,
    userName: session.user.nama,
    aksi: "HAPUS_LOKASI_PELATIHAN",
    modul: "PELATIHAN_LOKASI",
    detail: `Menghapus lokasi pelatihan "${deleted.namaLokasi}".`,
    dataSebelum: existing,
    dataSesudah: { id: deleted.id, deletedAt: deleted.deletedAt },
    ipAddress: extractClientIp(req.headers),
  });

  return NextResponse.json({ success: true, data: deleted });
}
