import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import type { DaftarUlangSubmissionItem } from "@/lib/daftar-ulang-api";
import {
  computeKelengkapanBerkas,
  upsertPesertaFromSubmission,
  type BerkasChecklistMap,
  type StatusPenerimaan,
} from "@/lib/peserta-daftar-ulang-sync";

export async function PATCH(req: NextRequest) {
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
          "Anda tidak memiliki izin memverifikasi data Peserta Daftar Ulang.",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      action?: "restore";
      externalId?: string;
      submission?: DaftarUlangSubmissionItem;
      berkasChecklist?: BerkasChecklistMap;
      statusPenerimaan?: StatusPenerimaan;
      alasanDitolak?: string | null;
    };

    const externalId =
      body.externalId?.trim() || body.submission?.id?.trim() || "";
    if (!externalId) {
      return NextResponse.json(
        { message: "ID peserta wajib disertakan." },
        { status: 400 }
      );
    }

    if (body.action === "restore") {
      if (session.user.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          {
            message:
              "Hanya Super Admin yang dapat memulihkan data peserta yang telah dihapus.",
          },
          { status: 403 }
        );
      }

      const target = await prisma.pesertaDaftarUlang.findUnique({
        where: { externalId },
      });
      if (!target) {
        return NextResponse.json(
          { message: "Data peserta tidak ditemukan." },
          { status: 404 }
        );
      }

      const restored = await prisma.pesertaDaftarUlang.update({
        where: { id: target.id },
        data: { deletedAt: null },
      });

      await catatLogAktivitas({
        userId: session.user.id,
        userName: session.user.nama,
        aksi: "RESTORE_PESERTA_DAFTAR_ULANG",
        modul: "PELATIHAN_DAFTAR_ULANG",
        detail: `Memulihkan peserta daftar ulang "${restored.nama}" (NIK: ${restored.nik}).`,
        dataSebelum: { id: target.id, deletedAt: target.deletedAt },
        dataSesudah: { id: restored.id, deletedAt: null },
        ipAddress: extractClientIp(req.headers),
      });

      return NextResponse.json({
        success: true,
        message: `Data peserta "${restored.nama}" berhasil dipulihkan.`,
      });
    }

    // Auto-upsert jika peserta masih dari Live API dan belum tersimpan di lokal
    let existing = await prisma.pesertaDaftarUlang.findUnique({
      where: { externalId },
      include: {
        paketPelatihan: {
          select: {
            membutuhkanAssesment: true,
            assesmentWajib: true,
          },
        },
      },
    });

    if (!existing) {
      if (!body.submission) {
        return NextResponse.json(
          {
            message:
              "Data peserta belum tersimpan di SIMPEL. Kirim payload submission untuk auto-sync.",
          },
          { status: 404 }
        );
      }
      await upsertPesertaFromSubmission(body.submission);
      existing = await prisma.pesertaDaftarUlang.findUnique({
        where: { externalId },
        include: {
          paketPelatihan: {
            select: {
              membutuhkanAssesment: true,
              assesmentWajib: true,
            },
          },
        },
      });
    }

    if (!existing || existing.deletedAt) {
      return NextResponse.json(
        { message: "Data peserta tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      );
    }

    const updateData: Prisma.PesertaDaftarUlangUpdateInput = {};

    if (body.berkasChecklist !== undefined) {
      const sanitizedChecklist: BerkasChecklistMap = {
        ktp: Boolean(body.berkasChecklist.ktp),
        ijazah: Boolean(body.berkasChecklist.ijazah),
        assesmen: Boolean(body.berkasChecklist.assesmen),
        formulirPendaftaran: Boolean(body.berkasChecklist.formulirPendaftaran),
        screenshotInstagram: Boolean(body.berkasChecklist.screenshotInstagram),
      };
      updateData.berkasChecklist =
        sanitizedChecklist as unknown as Prisma.InputJsonValue;
      updateData.kelengkapanBerkas = computeKelengkapanBerkas(
        sanitizedChecklist,
        existing.paketPelatihan.membutuhkanAssesment,
        existing.paketPelatihan.assesmentWajib
      );
    }

    if (body.statusPenerimaan !== undefined) {
      const validStatuses: StatusPenerimaan[] = [
        "BELUM_DIPUTUSKAN",
        "DITERIMA",
        "TIDAK_DITERIMA",
      ];
      if (!validStatuses.includes(body.statusPenerimaan)) {
        return NextResponse.json(
          { message: "Status penerimaan tidak valid." },
          { status: 400 }
        );
      }
      updateData.statusPenerimaan = body.statusPenerimaan;
      if (body.statusPenerimaan === "TIDAK_DITERIMA") {
        if (body.alasanDitolak !== undefined) {
          updateData.alasanDitolak = body.alasanDitolak?.trim() || null;
        }
      } else {
        updateData.alasanDitolak = null;
      }
    } else if (
      body.alasanDitolak !== undefined &&
      existing.statusPenerimaan === "TIDAK_DITERIMA"
    ) {
      updateData.alasanDitolak = body.alasanDitolak?.trim() || null;
    }

    const updated = await prisma.pesertaDaftarUlang.update({
      where: { id: existing.id },
      data: updateData,
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "VERIFIKASI_PESERTA_DAFTAR_ULANG",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: `Memperbarui verifikasi peserta "${updated.nama}" (NIK: ${updated.nik}): berkas ${updated.kelengkapanBerkas}, penerimaan ${updated.statusPenerimaan}${updated.alasanDitolak ? ` (alasan: ${updated.alasanDitolak})` : ""}.`,
      dataSebelum: {
        kelengkapanBerkas: existing.kelengkapanBerkas,
        statusPenerimaan: existing.statusPenerimaan,
        alasanDitolak: existing.alasanDitolak,
      },
      dataSesudah: {
        kelengkapanBerkas: updated.kelengkapanBerkas,
        statusPenerimaan: updated.statusPenerimaan,
        alasanDitolak: updated.alasanDitolak,
      },
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      data: {
        externalId: updated.externalId,
        isSynced: true,
        terverifikasiSisnaker: updated.terverifikasiSisnaker,
        berkasChecklist: updated.berkasChecklist,
        kelengkapanBerkas: updated.kelengkapanBerkas,
        statusPenerimaan: updated.statusPenerimaan,
        alasanDitolak: updated.alasanDitolak,
      },
      message: "Status verifikasi peserta berhasil diperbarui.",
    });
  } catch (error) {
    console.error("[VERIFY PESERTA DAFTAR ULANG] Error:", error);
    return NextResponse.json(
      { message: "Gagal memperbarui verifikasi peserta." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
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
        message: "Anda tidak memiliki izin menghapus data Peserta Daftar Ulang.",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      externalId?: string;
      submission?: DaftarUlangSubmissionItem;
    };

    const externalId =
      body.externalId?.trim() || body.submission?.id?.trim() || "";
    if (!externalId) {
      return NextResponse.json(
        { message: "ID peserta wajib disertakan." },
        { status: 400 }
      );
    }

    let existing = await prisma.pesertaDaftarUlang.findUnique({
      where: { externalId },
    });

    if (!existing) {
      if (!body.submission) {
        return NextResponse.json(
          { message: "Data peserta tidak ditemukan." },
          { status: 404 }
        );
      }
      await upsertPesertaFromSubmission(body.submission);
      existing = await prisma.pesertaDaftarUlang.findUnique({
        where: { externalId },
      });
    }

    if (!existing || existing.deletedAt) {
      return NextResponse.json(
        { message: "Data peserta tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      );
    }

    const deleted = await prisma.pesertaDaftarUlang.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "HAPUS_PESERTA_DAFTAR_ULANG",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: `Menghapus (soft delete) peserta daftar ulang "${deleted.nama}" (NIK: ${deleted.nik}).`,
      dataSebelum: { id: existing.id, deletedAt: null },
      dataSesudah: { id: deleted.id, deletedAt: deleted.deletedAt },
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      message: `Peserta "${deleted.nama}" berhasil dihapus (soft delete).`,
    });
  } catch (error) {
    console.error("[DELETE PESERTA DAFTAR ULANG] Error:", error);
    return NextResponse.json(
      { message: "Gagal menghapus data peserta." },
      { status: 500 }
    );
  }
}
