import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.paket_pelatihan"
  );
  if (!allowed) {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengakses menu Paket Pelatihan." },
      { status: 403 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const search = sp.get("search")?.trim() || "";
  const status = sp.get("status")?.trim() || "aktif";
  const tahunParam = sp.get("tahun")?.trim() || "";
  const jenisPelatihanId = sp.get("jenisPelatihanId")?.trim() || "";
  const page = Math.max(1, Number(sp.get("page") || "1") || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(sp.get("limit") || "15") || 15)
  );

  const where: Prisma.PaketPelatihanWhereInput = {};
  const isSuperAdmin = session.user.role === "SUPER_ADMIN";

  if (!isSuperAdmin || status === "aktif") {
    where.deletedAt = null;
  } else if (status === "terhapus") {
    where.deletedAt = { not: null };
  }

  if (tahunParam && !isNaN(Number(tahunParam))) {
    where.tahun = Number(tahunParam);
  }

  if (jenisPelatihanId && jenisPelatihanId !== "ALL") {
    where.jenisPelatihanId = jenisPelatihanId;
  }

  if (search) {
    where.OR = [
      {
        jenisPelatihan: {
          jenisPelatihan: { contains: search, mode: "insensitive" },
        },
      },
    ];
  }

  const [filteredTotal, rows] = await Promise.all([
    prisma.paketPelatihan.count({ where }),
    prisma.paketPelatihan.findMany({
      where,
      include: {
        jenisPelatihan: {
          select: {
            id: true,
            jenisPelatihan: true,
          },
        },
        _count: {
          select: {
            programs: {
              where: { deletedAt: null },
            },
          },
        },
      },
      orderBy: [
        { tahun: "desc" },
        { batch: "asc" },
        { createdAt: "desc" },
      ],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return NextResponse.json({
    success: true,
    data: rows,
    pagination: {
      total: filteredTotal,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
    },
  });
}

export async function POST(req: NextRequest) {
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
          "Hanya Administrator, Super Administrator, atau Admin Sub Unit berizin yang dapat menambahkan Paket Pelatihan.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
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

    if (!jenisPelatihanId) {
      return NextResponse.json(
        { message: "Jenis Pelatihan wajib dipilih." },
        { status: 400 }
      );
    }

    const jenis = await prisma.jenisPelatihan.findUnique({
      where: { id: jenisPelatihanId },
    });
    if (!jenis || jenis.deletedAt) {
      return NextResponse.json(
        { message: "Jenis Pelatihan yang dipilih tidak valid atau sudah dihapus." },
        { status: 400 }
      );
    }

    const parsedTahun = Number(tahun) || new Date().getFullYear();
    const parsedJam = Math.max(1, Number(jamPelatihanPerHari) || 8);

    // Hitung batch otomatis (tidak dapat diubah manual)
    const highestBatch = await prisma.paketPelatihan.findFirst({
      where: {
        jenisPelatihanId,
        tahun: parsedTahun,
        deletedAt: null,
      },
      orderBy: { batch: "desc" },
      select: { batch: true },
    });
    const parsedBatch = (highestBatch?.batch || 0) + 1;

    if (!tglMulaiPendaftaran || !tglAkhirPendaftaran) {
      return NextResponse.json(
        { message: "Tanggal Mulai dan Akhir Pendaftaran wajib diisi." },
        { status: 400 }
      );
    }

    if (!tglPengumuman) {
      return NextResponse.json(
        { message: "Tanggal Pengumuman wajib diisi." },
        { status: 400 }
      );
    }

    if (!tglMulaiDaftarUlang || !tglAkhirDaftarUlang) {
      return NextResponse.json(
        { message: "Tanggal Mulai dan Akhir Daftar Ulang wajib diisi." },
        { status: 400 }
      );
    }

    if (!tglMulaiPelatihan) {
      return NextResponse.json(
        { message: "Tanggal Mulai Pelatihan wajib diisi." },
        { status: 400 }
      );
    }

    // Logic penanganan tanggal tes (Tulis dan Wawancara terpisah)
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

    const created = await prisma.paketPelatihan.create({
      data: {
        jenisPelatihanId,
        tahun: parsedTahun,
        batch: parsedBatch,
        tglMulaiPendaftaran: new Date(tglMulaiPendaftaran),
        tglAkhirPendaftaran: new Date(tglAkhirPendaftaran),
        jenisTes,
        tesSekaligus: false,
        tglMulaiTesTulis: tulisMulai,
        tglAkhirTesTulis: tulisAkhir,
        tglMulaiTesWawancara: wawancaraMulai,
        tglAkhirTesWawancara: wawancaraAkhir,
        tglPengumuman: new Date(tglPengumuman),
        tglMulaiDaftarUlang: new Date(tglMulaiDaftarUlang),
        tglAkhirDaftarUlang: new Date(tglAkhirDaftarUlang),
        tglMulaiPelatihan: new Date(tglMulaiPelatihan),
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
        _count: {
          select: {
            programs: {
              where: { deletedAt: null },
            },
          },
        },
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "TAMBAH_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Menambahkan Paket Pelatihan ${jenis.jenisPelatihan} - Batch ${parsedBatch} (Tahun ${parsedTahun}).`,
      dataSesudah: created,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: created,
      message: `Paket Pelatihan "${jenis.jenisPelatihan} - Batch ${parsedBatch}" berhasil ditambahkan.`,
    });
  } catch (error) {
    console.error("[API PAKET PELATIHAN POST] Error:", error);
    return NextResponse.json(
      { message: "Gagal menambahkan Paket Pelatihan." },
      { status: 500 }
    );
  }
}
