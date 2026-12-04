import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import {
  fetchDaftarUlangPeserta,
  type DaftarUlangSubmissionItem,
} from "@/lib/daftar-ulang-api";

function parseWibTimestampOrIso(
  wibStr: string | undefined,
  isoFallback?: string
): Date {
  if (isoFallback) {
    const d = new Date(isoFallback);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (wibStr) {
    // Format: "DD/MM/YYYY HH:mm:ss WIB"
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

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      {
        message:
          "Anda tidak memiliki izin menyinkronkan data Peserta Daftar Ulang.",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      paketPelatihanId?: string;
      paketPelatihanProgramId?: string;
    };

    const paketPelatihanId = body.paketPelatihanId?.trim() || "";
    const paketPelatihanProgramId =
      body.paketPelatihanProgramId?.trim() || "";

    if (!paketPelatihanId) {
      return NextResponse.json(
        { message: "paketPelatihanId wajib disertakan." },
        { status: 400 }
      );
    }

    // Pastikan paket & program target valid di SIMPEL
    const paket = await prisma.paketPelatihan.findFirst({
      where: { id: paketPelatihanId, deletedAt: null },
      include: { jenisPelatihan: { select: { jenisPelatihan: true } } },
    });
    if (!paket) {
      return NextResponse.json(
        { message: "Paket pelatihan tidak ditemukan." },
        { status: 404 }
      );
    }

    if (paketPelatihanProgramId) {
      const link = await prisma.paketPelatihanProgram.findFirst({
        where: {
          id: paketPelatihanProgramId,
          paketPelatihanId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!link) {
        return NextResponse.json(
          { message: "Program pelatihan pada paket ini tidak ditemukan." },
          { status: 404 }
        );
      }
    }

    // Tarik semua halaman dari API form-daftar-ulang secara inkremental
    const allItems: DaftarUlangSubmissionItem[] = [];
    let page = 1;
    const limit = 200;
    while (true) {
      const res = await fetchDaftarUlangPeserta({
        paketId: paketPelatihanId,
        paketPelatihanProgramId: paketPelatihanProgramId || undefined,
        page,
        limit,
      });
      allItems.push(...res.data);
      if (allItems.length >= res.total || res.data.length < limit) {
        break;
      }
      page += 1;
    }

    let createdCount = 0;
    let updatedCount = 0;
    const now = new Date();

    for (const item of allItems) {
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

      const commonData = {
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
        await prisma.pesertaDaftarUlang.create({
          data: {
            externalId: item.id,
            ...commonData,
          },
        });
        createdCount += 1;
      } else if (!existing.deletedAt) {
        await prisma.pesertaDaftarUlang.update({
          where: { id: existing.id },
          data: commonData,
        });
        updatedCount += 1;
      }
    }

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "SYNC_PESERTA_DAFTAR_ULANG",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: `Sinkronisasi peserta daftar ulang paket "${paket.jenisPelatihan.jenisPelatihan} - Batch ${paket.batch} (${paket.tahun})"${paketPelatihanProgramId ? ` (program ID ${paketPelatihanProgramId})` : ""}: ${createdCount} baru, ${updatedCount} diperbarui.`,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      syncedCount: createdCount + updatedCount,
      createdCount,
      updatedCount,
      message: `Sinkronisasi selesai: ${createdCount} peserta baru disimpan, ${updatedCount} data diperbarui.`,
    });
  } catch (error) {
    console.error("[SYNC PESERTA DAFTAR ULANG] Error:", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Gagal menyinkronkan data peserta daftar ulang.",
      },
      { status: 500 }
    );
  }
}
