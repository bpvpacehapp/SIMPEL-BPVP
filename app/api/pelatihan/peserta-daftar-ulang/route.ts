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
  const status = sp.get("status")?.trim() || "aktif";
  const isSuperAdmin = session.user.role === "SUPER_ADMIN";
  const effectiveStatus = isSuperAdmin ? status : "aktif";
  const page = Math.max(1, Number(sp.get("page") || "1") || 1);
  const limit = Math.min(
    200,
    Math.max(1, Number(sp.get("limit") || "50") || 50)
  );

  let liveError: string | null = null;

  if (source !== "local" && effectiveStatus === "aktif") {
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
              },
              select: {
                externalId: true,
                deletedAt: true,
                terverifikasiSisnaker: true,
                sisnakerSyncedAt: true,
                berkasChecklist: true,
                kelengkapanBerkas: true,
                statusPenerimaan: true,
                alasanDitolak: true,
              },
            })
          : [];
      const syncedMap = new Map(syncedRows.map((r) => [r.externalId, r]));

      const data = liveRes.data
        .filter((item) => !syncedMap.get(item.id)?.deletedAt)
        .map((item) => {
          const local = syncedMap.get(item.id);
          return {
            ...item,
            isSynced: Boolean(local),
            deletedAt: null,
            terverifikasiSisnaker: local?.terverifikasiSisnaker ?? false,
            sisnakerSyncedAt: local?.sisnakerSyncedAt?.toISOString() ?? null,
            berkasChecklist:
              (local?.berkasChecklist as Record<string, boolean> | undefined) ??
              {},
            kelengkapanBerkas:
              (local?.kelengkapanBerkas as "LENGKAP" | "TIDAK_LENGKAP") ??
              "TIDAK_LENGKAP",
            statusPenerimaan:
              (local?.statusPenerimaan as
                | "BELUM_DIPUTUSKAN"
                | "DITERIMA"
                | "TIDAK_DITERIMA") ?? "BELUM_DIPUTUSKAN",
            alasanDitolak: local?.alasanDitolak ?? null,
          };
        });

      const hiddenDeletedCount = liveRes.data.length - data.length;

      return NextResponse.json({
        success: true,
        source: "live",
        liveError: null,
        total: Math.max(0, liveRes.total - hiddenDeletedCount),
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

  // Fallback ke data lokal SIMPEL (atau saat source=local / status=terhapus|semua)
  const where: Prisma.PesertaDaftarUlangWhereInput = {};
  if (effectiveStatus === "aktif") {
    where.deletedAt = null;
  } else if (effectiveStatus === "terhapus") {
    where.deletedAt = { not: null };
  }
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
    deletedAt: row.deletedAt?.toISOString() ?? null,
    terverifikasiSisnaker: row.terverifikasiSisnaker,
    sisnakerSyncedAt: row.sisnakerSyncedAt?.toISOString() ?? null,
    berkasChecklist:
      (row.berkasChecklist as Record<string, boolean> | undefined) ?? {},
    kelengkapanBerkas:
      (row.kelengkapanBerkas as "LENGKAP" | "TIDAK_LENGKAP") ??
      "TIDAK_LENGKAP",
    statusPenerimaan:
      (row.statusPenerimaan as
        | "BELUM_DIPUTUSKAN"
        | "DITERIMA"
        | "TIDAK_DITERIMA") ?? "BELUM_DIPUTUSKAN",
    alasanDitolak: row.alasanDitolak ?? null,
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
