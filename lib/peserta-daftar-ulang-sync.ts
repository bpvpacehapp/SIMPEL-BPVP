import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { DaftarUlangSubmissionItem } from "@/lib/daftar-ulang-api";

export type BerkasKey =
  | "ktp"
  | "ijazah"
  | "assesmen"
  | "formulirPendaftaran"
  | "screenshotInstagram";

export type BerkasChecklistMap = Partial<Record<BerkasKey, boolean>>;

export type StatusPenerimaan =
  | "BELUM_DIPUTUSKAN"
  | "DITERIMA"
  | "TIDAK_DITERIMA";

export function computeKelengkapanBerkas(
  checklist: BerkasChecklistMap,
  membutuhkanAssesment: boolean,
  assesmentWajib: boolean
): "LENGKAP" | "TIDAK_LENGKAP" {
  const requiredKeys: BerkasKey[] = [
    "ktp",
    "ijazah",
    "formulirPendaftaran",
    "screenshotInstagram",
  ];
  if (membutuhkanAssesment && assesmentWajib) {
    requiredKeys.push("assesmen");
  }
  const allChecked = requiredKeys.every((k) => Boolean(checklist[k]));
  return allChecked ? "LENGKAP" : "TIDAK_LENGKAP";
}

function parseWibTimestampOrIso(
  wibStr: string | undefined,
  isoFallback?: string
): Date {
  if (isoFallback) {
    const d = new Date(isoFallback);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (wibStr) {
    const m = wibStr.match(
      /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/
    );
    if (m) {
      const [, dd, mm, yyyy, hh, min, ss] = m;
      const d = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+07:00`);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return new Date();
}

export async function upsertPesertaFromSubmission(
  item: DaftarUlangSubmissionItem
): Promise<{ action: "created" | "updated" | "skipped"; id: string }> {
  const existing = await prisma.pesertaDaftarUlang.findUnique({
    where: { externalId: item.id },
    select: { id: true, deletedAt: true },
  });

  const tanggalLahirDate = new Date(
    `${item.tanggalLahirIso || "1990-01-01"}T00:00:00.000Z`
  );
  const submittedAtDate = parseWibTimestampOrIso(
    item.createdAt,
    item.createdAtIso
  );
  const waktuPersetujuanDate = parseWibTimestampOrIso(
    item.waktuPersetujuan,
    item.createdAtIso
  );
  const now = new Date();

  const commonData = {
    nomorBukti: item.nomorBukti,
    paketPelatihanId: item.paketId,
    paketPelatihanProgramId: item.paketPelatihanProgramId,
    nik: item.nik,
    nama: item.nama,
    tempatLahir: item.tempatLahir,
    tanggalLahir: tanggalLahirDate,
    jenisKelamin: item.jenisKelamin,
    alamatKtp: item.alamatKtp,
    pendidikanTerakhir: item.pendidikanTerakhir,
    provinsiKode: item.provinsiKode,
    provinsiNama: item.provinsiNama,
    kabupatenKode: item.kabupatenKode,
    kabupatenNama: item.kabupatenNama,
    kecamatanKode: item.kecamatanKode,
    kecamatanNama: item.kecamatanNama,
    kelurahanKode: item.kelurahanKode,
    kelurahanNama: item.kelurahanNama,
    noWhatsapp: item.noWhatsapp,
    noDarurat: item.noDarurat,
    email: item.email,
    waktuPersetujuan: waktuPersetujuanDate,
    submittedAt: submittedAtDate,
    filesJson: item.files as unknown as Prisma.InputJsonValue,
    syncedAt: now,
  };

  if (!existing) {
    const created = await prisma.pesertaDaftarUlang.create({
      data: {
        externalId: item.id,
        ...commonData,
      },
      select: { id: true },
    });
    return { action: "created", id: created.id };
  }

  if (existing.deletedAt) {
    return { action: "skipped", id: existing.id };
  }

  await prisma.pesertaDaftarUlang.update({
    where: { id: existing.id },
    data: commonData,
  });
  return { action: "updated", id: existing.id };
}
