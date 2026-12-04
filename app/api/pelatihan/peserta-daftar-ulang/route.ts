import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import {
  fetchDaftarUlangPeserta,
  type DaftarUlangFileItem,
  type DaftarUlangSubmissionItem,
} from "@/lib/daftar-ulang-api";
import { toRoman } from "@/lib/training-schedule";

function formatDateDdMmYyyy(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatDateTimeWib(d: Date): string {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${fmt.format(d).replace(",", "")} WIB`;
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed) {
    return NextResponse.json(
      {
        message:
          "Anda tidak memiliki izin mengakses menu Peserta Daftar Ulang.",
      },
      { status: 403 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const paketId = sp.get("paketId")?.trim() || "";
  const paketPelatihanProgramId =
    sp.get("paketPelatihanProgramId")?.trim() || "";
  const q = sp.get("q")?.trim() || "";
  const source = sp.get("source")?.trim() || "live";
  const page = Math.max(1, Number(sp.get("page") || "1") || 1);
  const limit = Math.min(
    200,
    Math.max(1, Number(sp.get("limit") || "50") || 50)
  );

  let liveError: string | null = null;

  if (source !== "local") {
    try {
      const liveRes = await fetchDaftarUlangPeserta({
        paketId: paketId || undefined,
        paketPelatihanProgramId: paketPelatihanProgramId || undefined,
        q: q || undefined,
        page,
        limit,
      });

      const externalIds = liveRes.data.map((item) => item.id);
      const syncedRows =
        externalIds.length > 0
          ? await prisma.pesertaDaftarUlang.findMany({
              where: {
                externalId: { in: externalIds },
                deletedAt: null,
              },
              select: { externalId: true },
            })
          : [];
      const syncedSet = new Set(syncedRows.map((r) => r.externalId));

      const data = liveRes.data.map((item) => ({
        ...item,
        isSynced: syncedSet.has(item.id),
      }));

      return NextResponse.json({
        success: true,
        source: "live",
        liveError: null,
        total: liveRes.total,
        page: liveRes.page,
        limit: liveRes.limit,
        data,
      });
    } catch (error) {
      liveError =
        error instanceof Error
          ? error.message
          : "Gagal terhubung ke server Form Daftar Ulang.";
    }
  }

  // Fallback ke data lokal SIMPEL (atau saat source=local)
  const where: Prisma.PesertaDaftarUlangWhereInput = {
    deletedAt: null,
  };
  if (paketId) where.paketPelatihanId = paketId;
  if (paketPelatihanProgramId) {
    where.paketPelatihanProgramId = paketPelatihanProgramId;
  }
  if (q) {
    where.OR = [
      { nama: { contains: q, mode: "insensitive" } },
      { nik: { contains: q } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, localRows] = await Promise.all([
    prisma.pesertaDaftarUlang.count({ where }),
    prisma.pesertaDaftarUlang.findMany({
      where,
      include: {
        paketPelatihan: {
          include: { jenisPelatihan: { select: { jenisPelatihan: true } } },
        },
        paketPelatihanProgram: {
          include: {
            program: { select: { title: true } },
            lokasiPelatihan: { select: { namaLokasi: true } },
          },
        },
      },
      orderBy: { submittedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const data: DaftarUlangSubmissionItem[] = localRows.map((row) => ({
    id: row.externalId,
    paketId: row.paketPelatihanId,
    paketPelatihanProgramId: row.paketPelatihanProgramId,
    namaPaket: `${row.paketPelatihan.jenisPelatihan.jenisPelatihan} - Batch ${toRoman(row.paketPelatihan.batch)} (${row.paketPelatihan.tahun})`,
    namaProgramLengkap: `${row.paketPelatihanProgram.program.title} ${toRoman(row.paketPelatihanProgram.kelas)}`,
    namaLokasi:
      row.paketPelatihanProgram.lokasiPelatihan?.namaLokasi ||
      "BPVP Banda Aceh",
    tglMulaiPelatihan: (
      row.paketPelatihanProgram.tglMulaiPelatihan ??
      row.paketPelatihan.tglMulaiPelatihan
    )
      .toISOString()
      .slice(0, 10),
    tglAkhirDaftarUlang: row.paketPelatihan.tglAkhirDaftarUlang
      .toISOString()
      .slice(0, 10),
    nik: row.nik,
    nama: row.nama,
    tempatLahir: row.tempatLahir,
    tanggalLahir: formatDateDdMmYyyy(row.tanggalLahir),
    tanggalLahirIso: row.tanggalLahir.toISOString().slice(0, 10),
    jenisKelamin: row.jenisKelamin,
    alamatKtp: row.alamatKtp,
    pendidikanTerakhir: row.pendidikanTerakhir,
    provinsiKode: row.provinsiKode,
    provinsiNama: row.provinsiNama,
    kabupatenKode: row.kabupatenKode,
    kabupatenNama: row.kabupatenNama,
    kecamatanKode: row.kecamatanKode,
    kecamatanNama: row.kecamatanNama,
    kelurahanKode: row.kelurahanKode,
    kelurahanNama: row.kelurahanNama,
    noWhatsapp: row.noWhatsapp,
    noDarurat: row.noDarurat,
    email: row.email,
    waktuPersetujuan: formatDateTimeWib(row.waktuPersetujuan),
    createdAt: formatDateTimeWib(row.submittedAt),
    createdAtIso: row.submittedAt.toISOString(),
    files: Array.isArray(row.filesJson)
      ? (row.filesJson as unknown as DaftarUlangFileItem[])
      : [],
    isSynced: true,
  }));

  return NextResponse.json({
    success: true,
    source: source === "local" ? "local" : "local_fallback",
    liveError,
    total,
    page,
    limit,
    data,
  });
}
