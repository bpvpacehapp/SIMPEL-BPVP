import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { toRoman } from "@/lib/training-schedule";

export const PUBLIC_API_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin":
    process.env.EXTERNAL_API_ALLOWED_ORIGIN?.trim() || "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key, Authorization",
};

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Validasi API Key opsional untuk aplikasi eksternal (Daftar Ulang).
 * Jika `EXTERNAL_API_KEY` diset di `.env`, header `x-api-key` atau
 * `Authorization: Bearer <key>` wajib cocok.
 */
export function verifyExternalApiKey(req: NextRequest): NextResponse | null {
  const configuredKey = process.env.EXTERNAL_API_KEY?.trim();
  if (!configuredKey) return null;

  const headerKey = req.headers.get("x-api-key")?.trim() || "";
  const authHeader = req.headers.get("authorization")?.trim() || "";
  const bearerKey = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const providedKey = headerKey || bearerKey;
  if (!providedKey || !safeEqual(providedKey, configuredKey)) {
    return NextResponse.json(
      { success: false, message: "API Key tidak valid atau tidak ditemukan." },
      { status: 401, headers: PUBLIC_API_CORS_HEADERS }
    );
  }
  return null;
}

export const paketPublicInclude = {
  jenisPelatihan: {
    select: {
      id: true,
      jenisPelatihan: true,
    },
  },
  programs: {
    where: {
      deletedAt: null,
      program: { deletedAt: null },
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
          subVocationalName: true,
        },
      },
      lokasiPelatihan: {
        select: {
          id: true,
          namaLokasi: true,
          provinsiNama: true,
          kabupatenNama: true,
          alamatLengkap: true,
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.PaketPelatihanInclude;

type PaketPublicPayload = Prisma.PaketPelatihanGetPayload<{
  include: typeof paketPublicInclude;
}>;

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getDaftarUlangStatus(
  start: Date,
  end: Date,
  now: Date = new Date()
): {
  statusDaftarUlang: "BELUM_DIBUKA" | "DIBUKA" | "DITUTUP";
  isDaftarUlangAktif: boolean;
} {
  const todayStr = toDateOnly(now);
  const startStr = toDateOnly(start);
  const endStr = toDateOnly(end);

  if (todayStr < startStr) {
    return { statusDaftarUlang: "BELUM_DIBUKA", isDaftarUlangAktif: false };
  }
  if (todayStr > endStr) {
    return { statusDaftarUlang: "DITUTUP", isDaftarUlangAktif: false };
  }
  return { statusDaftarUlang: "DIBUKA", isDaftarUlangAktif: true };
}

export function serializePublicPaket(paket: PaketPublicPayload) {
  const { statusDaftarUlang, isDaftarUlangAktif } = getDaftarUlangStatus(
    paket.tglMulaiDaftarUlang,
    paket.tglAkhirDaftarUlang
  );
  const batchRomawi = toRoman(paket.batch);

  return {
    id: paket.id,
    tahun: paket.tahun,
    batch: paket.batch,
    batchRomawi,
    namaPaket: `${paket.jenisPelatihan.jenisPelatihan} - Batch ${batchRomawi} (${paket.tahun})`,
    jenisPelatihan: paket.jenisPelatihan,
    tglMulaiPendaftaran: toDateOnly(paket.tglMulaiPendaftaran),
    tglAkhirPendaftaran: toDateOnly(paket.tglAkhirPendaftaran),
    jenisTes: paket.jenisTes,
    tesSekaligus: paket.tesSekaligus,
    tglMulaiTesTulis: paket.tglMulaiTesTulis
      ? toDateOnly(paket.tglMulaiTesTulis)
      : null,
    tglAkhirTesTulis: paket.tglAkhirTesTulis
      ? toDateOnly(paket.tglAkhirTesTulis)
      : null,
    tglMulaiTesWawancara: paket.tglMulaiTesWawancara
      ? toDateOnly(paket.tglMulaiTesWawancara)
      : null,
    tglAkhirTesWawancara: paket.tglAkhirTesWawancara
      ? toDateOnly(paket.tglAkhirTesWawancara)
      : null,
    tglPengumuman: toDateOnly(paket.tglPengumuman),
    tglMulaiDaftarUlang: toDateOnly(paket.tglMulaiDaftarUlang),
    tglAkhirDaftarUlang: toDateOnly(paket.tglAkhirDaftarUlang),
    statusDaftarUlang,
    isDaftarUlangAktif,
    tglMulaiPelatihan: toDateOnly(paket.tglMulaiPelatihan),
    jamPelatihanPerHari: paket.jamPelatihanPerHari,
    sabtuMasuk: paket.sabtuMasuk,
    membutuhkanAssesment: paket.membutuhkanAssesment,
    assesmentWajib: paket.membutuhkanAssesment && paket.assesmentWajib,
    formatFileAssesment: paket.membutuhkanAssesment ? "PDF" : null,
    totalProgram: paket.programs.length,
    programs: paket.programs.map((lp) => {
      const kelasRomawi = toRoman(lp.kelas);
      return {
        id: lp.id,
        programId: lp.programId,
        kelas: lp.kelas,
        kelasRomawi,
        namaProgramLengkap: `${lp.program.title} ${kelasRomawi}`,
        tglMulaiPelatihan: toDateOnly(
          lp.tglMulaiPelatihan ?? paket.tglMulaiPelatihan
        ),
        sabtuMasuk: lp.sabtuMasuk ?? paket.sabtuMasuk,
        lokasi: lp.lokasiPelatihan
          ? {
              id: lp.lokasiPelatihan.id,
              namaLokasi: lp.lokasiPelatihan.namaLokasi,
              provinsiNama: lp.lokasiPelatihan.provinsiNama,
              kabupatenNama: lp.lokasiPelatihan.kabupatenNama,
              alamatLengkap: lp.lokasiPelatihan.alamatLengkap,
            }
          : {
              id: null,
              namaLokasi: "BPVP Banda Aceh",
              provinsiNama: "Aceh",
              kabupatenNama: "Kota Banda Aceh",
              alamatLengkap: null,
            },
        program: lp.program,
      };
    }),
  };
}
