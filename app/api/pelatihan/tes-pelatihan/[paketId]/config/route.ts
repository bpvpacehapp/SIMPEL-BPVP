import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ paketId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.tes_pelatihan"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { paketId } = await context.params;
  const config = await prisma.tesPelatihanConfig.findUnique({
    where: { paketPelatihanId: paketId },
  });

  return NextResponse.json({
    data: {
      paketPelatihanId: paketId,
      isActive: config?.isActive ?? false,
      durasiMenit: config?.durasiMenit ?? 60,
      waktuMulai: config?.waktuMulai?.toISOString() ?? null,
      waktuSelesai: config?.waktuSelesai?.toISOString() ?? null,
    },
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ paketId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.tes_pelatihan"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { paketId } = await context.params;
  const body = (await req.json()) as {
    isActive?: boolean;
    durasiMenit?: number;
    waktuMulai?: string | null;
    waktuSelesai?: string | null;
  };

  const existing = await prisma.tesPelatihanConfig.findUnique({
    where: { paketPelatihanId: paketId },
  });

  const nextIsActive =
    typeof body.isActive === "boolean"
      ? body.isActive
      : (existing?.isActive ?? false);

  const durasiMenit =
    typeof body.durasiMenit === "number" && body.durasiMenit > 0
      ? Math.round(body.durasiMenit)
      : (existing?.durasiMenit ?? 60);

  const waktuMulai =
    body.waktuMulai !== undefined
      ? body.waktuMulai
        ? new Date(body.waktuMulai)
        : null
      : (existing?.waktuMulai ?? null);

  const waktuSelesai =
    body.waktuSelesai !== undefined
      ? body.waktuSelesai
        ? new Date(body.waktuSelesai)
        : null
      : (existing?.waktuSelesai ?? null);

  if (waktuMulai && waktuSelesai && waktuSelesai <= waktuMulai) {
    return NextResponse.json(
      { message: "Waktu berakhir tes harus lebih besar dari waktu mulai." },
      { status: 400 }
    );
  }

  const saved = await prisma.tesPelatihanConfig.upsert({
    where: { paketPelatihanId: paketId },
    create: {
      paketPelatihanId: paketId,
      isActive: nextIsActive,
      durasiMenit,
      waktuMulai,
      waktuSelesai,
      updatedById: session.user.id,
    },
    update: {
      isActive: nextIsActive,
      durasiMenit,
      waktuMulai,
      waktuSelesai,
      updatedById: session.user.id,
    },
  });

  const cfUrl = process.env.CLOUDFLARE_TES_API_URL?.trim();
  if (cfUrl) {
    try {
      const paketDetail = await prisma.paketPelatihan.findUnique({
        where: { id: paketId },
        include: {
          jenisPelatihan: { select: { id: true, jenisPelatihan: true } },
          programs: {
            where: { deletedAt: null, program: { deletedAt: null } },
            include: {
              program: { select: { id: true, title: true } },
              lokasiPelatihan: { select: { id: true, namaLokasi: true } },
            },
          },
          _count: {
            select: { tesQuestions: { where: { deletedAt: null } } },
          },
        },
      });

      await fetch(`${cfUrl.replace(/\/$/, "")}/api/admin/config`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.CLOUDFLARE_TES_API_KEY
            ? { "x-api-key": process.env.CLOUDFLARE_TES_API_KEY }
            : {}),
        },
        body: JSON.stringify({
          paketPelatihanId: paketId,
          namaPaket: paketDetail
            ? `${paketDetail.jenisPelatihan.jenisPelatihan} - Batch ${paketDetail.batch} (${paketDetail.tahun})`
            : paketId,
          tahun: paketDetail?.tahun ?? 2026,
          batch: paketDetail?.batch ?? 1,
          isActive: saved.isActive,
          durasiMenit: saved.durasiMenit,
          waktuMulai: saved.waktuMulai?.toISOString() ?? null,
          waktuSelesai: saved.waktuSelesai?.toISOString() ?? null,
          totalSoal: paketDetail?._count.tesQuestions ?? 0,
          programs:
            paketDetail?.programs.map((lp) => ({
              id: lp.id,
              programId: lp.programId,
              namaProgram: lp.program.title,
              kelas: lp.kelas,
              lokasi: lp.lokasiPelatihan?.namaLokasi ?? null,
            })) ?? [],
        }),
      });
    } catch (err) {
      console.warn("[TES PELATIHAN CONFIG] Sync Cloudflare gagal:", err);
    }
  }

  return NextResponse.json({
    message:
      typeof body.isActive === "boolean" && body.durasiMenit === undefined
        ? saved.isActive
          ? "Paket tes berhasil diaktifkan."
          : "Paket tes berhasil dinonaktifkan."
        : "Jadwal & durasi tes berhasil disimpan.",
    data: {
      paketPelatihanId: paketId,
      isActive: saved.isActive,
      durasiMenit: saved.durasiMenit,
      waktuMulai: saved.waktuMulai?.toISOString() ?? null,
      waktuSelesai: saved.waktuSelesai?.toISOString() ?? null,
    },
  });
}
