import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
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

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.lokasi_pelatihan"
  );
  if (!allowed) {
    return NextResponse.json(
      {
        message: "Anda tidak memiliki izin mengakses menu Lokasi Pelatihan.",
      },
      { status: 403 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const search = sp.get("search")?.trim() || "";
  const status = sp.get("status")?.trim() || "aktif";
  const page = Math.max(1, Number(sp.get("page") || "1") || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(sp.get("limit") || "15") || 15)
  );

  const where: Prisma.LokasiPelatihanWhereInput = {};
  const isSuperAdmin = session.user.role === "SUPER_ADMIN";

  if (!isSuperAdmin || status === "aktif") {
    where.deletedAt = null;
  } else if (status === "terhapus") {
    where.deletedAt = { not: null };
  }
  // status === "semua" for SUPER_ADMIN shows both active and soft-deleted records

  if (search) {
    where.OR = [
      { namaLokasi: { contains: search, mode: "insensitive" } },
      { provinsiNama: { contains: search, mode: "insensitive" } },
      { kabupatenNama: { contains: search, mode: "insensitive" } },
      { alamatLengkap: { contains: search, mode: "insensitive" } },
    ];
  }

  const [filteredTotal, rows] = await Promise.all([
    prisma.lokasiPelatihan.count({ where }),
    prisma.lokasiPelatihan.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { namaLokasi: "asc" }],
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
    "pelatihan.lokasi_pelatihan"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menambah Lokasi Pelatihan." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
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

    const created = await prisma.lokasiPelatihan.create({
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
      aksi: "TAMBAH_LOKASI_PELATIHAN",
      modul: "PELATIHAN_LOKASI",
      detail: `Menambah lokasi pelatihan "${created.namaLokasi}" (${created.kabupatenNama}, ${created.provinsiNama}).`,
      dataSesudah: created,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        message: toUserFriendlyMessage(
          err,
          "Gagal menambahkan data lokasi pelatihan."
        ),
      },
      { status: 500 }
    );
  }
}
