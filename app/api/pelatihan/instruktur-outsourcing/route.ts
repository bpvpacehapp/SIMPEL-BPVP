import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { toUserFriendlyMessage } from "@/lib/error-messages";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.instruktur_outsourcing"
  );
  if (!allowed) {
    return NextResponse.json(
      {
        message:
          "Anda tidak memiliki izin mengakses menu Instruktur Outsourcing.",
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

  const where: Prisma.InstrukturOutsourcingWhereInput = {};
  const isSuperAdmin = session.user.role === "SUPER_ADMIN";

  if (!isSuperAdmin || status === "aktif") {
    where.deletedAt = null;
  } else if (status === "terhapus") {
    where.deletedAt = { not: null };
  }

  if (search) {
    where.OR = [
      { namaLengkap: { contains: search, mode: "insensitive" } },
      { nik: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { noHp: { contains: search, mode: "insensitive" } },
      { asalInstansi: { contains: search, mode: "insensitive" } },
    ];
  }

  const [filteredTotal, rows] = await Promise.all([
    prisma.instrukturOutsourcing.count({ where }),
    prisma.instrukturOutsourcing.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { namaLengkap: "asc" }],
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
    "pelatihan.instruktur_outsourcing"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      {
        message:
          "Hanya Administrator, Super Administrator, atau Admin Sub Unit berizin yang dapat menambahkan Instruktur Outsourcing.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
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

    const cleanNama = String(namaLengkap || "").trim();
    const cleanNik = String(nik || "").replace(/\D/g, "");
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanNoHp = String(noHp || "").trim();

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
      where: { nik: cleanNik, deletedAt: null },
    });
    if (dupNik) {
      return NextResponse.json(
        {
          message: `NIK ${cleanNik} sudah terdaftar atas nama "${dupNik.namaLengkap}".`,
        },
        { status: 409 }
      );
    }

    if (
      !jenisKelamin ||
      !tanggalLahir ||
      !tempatLahir?.trim() ||
      !agama ||
      !statusPerkawinan ||
      !pendidikanTerakhir ||
      !cleanNoHp ||
      !cleanEmail ||
      !asalInstansi?.trim() ||
      !alamatInstansi?.trim()
    ) {
      return NextResponse.json(
        { message: "Seluruh data identitas instruktur wajib dilengkapi." },
        { status: 400 }
      );
    }

    if (
      !provinsiId ||
      !provinsiNama ||
      !kabupatenId ||
      !kabupatenNama ||
      !kecamatanId ||
      !kecamatanNama ||
      !desaId ||
      !desaNama ||
      !alamatDetail?.trim()
    ) {
      return NextResponse.json(
        { message: "Seluruh data alamat domisili wajib dilengkapi." },
        { status: 400 }
      );
    }

    let safeFoto: string | null = null;
    if (typeof fotoProfil === "string" && fotoProfil.trim()) {
      if (!fotoProfil.startsWith("data:image/")) {
        return NextResponse.json(
          { message: "Format foto profil tidak valid." },
          { status: 400 }
        );
      }
      // Batas ~2MB untuk base64 hasil kompresi
      if (fotoProfil.length > 2_800_000) {
        return NextResponse.json(
          { message: "Ukuran foto profil terlalu besar setelah kompresi." },
          { status: 400 }
        );
      }
      safeFoto = fotoProfil;
    }

    const created = await prisma.instrukturOutsourcing.create({
      data: {
        fotoProfil: safeFoto,
        namaLengkap: cleanNama,
        nik: cleanNik,
        jenisKelamin,
        tanggalLahir: new Date(tanggalLahir),
        tempatLahir: String(tempatLahir).trim(),
        agama,
        statusPerkawinan,
        pendidikanTerakhir,
        noHp: cleanNoHp,
        email: cleanEmail,
        asalInstansi: String(asalInstansi).trim(),
        alamatInstansi: String(alamatInstansi).trim(),
        provinsiId,
        provinsiNama,
        kabupatenId,
        kabupatenNama,
        kecamatanId,
        kecamatanNama,
        desaId,
        desaNama,
        alamatDetail: String(alamatDetail).trim(),
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "TAMBAH_INSTRUKTUR_OUTSOURCING",
      modul: "PELATIHAN_INSTRUKTUR",
      detail: `Menambahkan instruktur outsourcing "${created.namaLengkap}" (NIK: ${created.nik}).`,
      dataSesudah: {
        id: created.id,
        namaLengkap: created.namaLengkap,
        nik: created.nik,
        email: created.email,
      },
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: created,
      message: `Instruktur "${created.namaLengkap}" berhasil ditambahkan.`,
    });
  } catch (error) {
    console.error("[API INSTRUKTUR OUTSOURCING POST] Error:", error);
    return NextResponse.json(
      {
        message: toUserFriendlyMessage(
          error,
          "Gagal menyimpan data Instruktur Outsourcing."
        ),
      },
      { status: 500 }
    );
  }
}
