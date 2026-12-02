import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { searchProglatProgramsAjax } from "@/lib/proglat";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const status = req.nextUrl.searchParams.get("status")?.trim() || "aktif";
  const isSuperAdmin = session.user.role === "SUPER_ADMIN";

  const deletedAtFilter =
    !isSuperAdmin || status === "aktif"
      ? { deletedAt: null }
      : status === "terhapus"
        ? { deletedAt: { not: null } }
        : {};

  const rows = await prisma.paketPelatihanProgram.findMany({
    where: { paketPelatihanId: id, ...deletedAtFilter },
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
          publishedAt: true,
        },
      },
      instrukturs: {
        include: {
          user: {
            select: {
              id: true,
              nama: true,
              nip: true,
              jabatan: true,
              unitKerja: true,
            },
          },
          outsourcing: {
            select: {
              id: true,
              namaLengkap: true,
              nik: true,
              asalInstansi: true,
            },
          },
        },
        orderBy: [{ peran: "asc" }, { createdAt: "asc" }],
      },
      lokasiPelatihan: {
        select: {
          id: true,
          namaLokasi: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    success: true,
    data: rows,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
      { message: "Anda tidak memiliki izin menambahkan program ke Paket Pelatihan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const paket = await prisma.paketPelatihan.findUnique({
    where: { id },
    include: { jenisPelatihan: true },
  });
  if (!paket || paket.deletedAt) {
    return NextResponse.json(
      { message: "Paket Pelatihan tidak ditemukan atau sudah dihapus." },
      { status: 404 }
    );
  }

  try {
    const body = (await req.json()) as {
      programId?: string;
      mode?: "check" | "use_existing" | "use_latest";
      latestProgramId?: string;
      latestSource?: "local" | "api";
      lokasiPelatihanId?: string | null;
    };

    const programId = body.programId?.trim() || "";
    const lokasiPelatihanId = body.lokasiPelatihanId?.trim() || null;

    if (lokasiPelatihanId) {
      const lokasiExists = await prisma.lokasiPelatihan.findFirst({
        where: { id: lokasiPelatihanId, deletedAt: null },
        select: { id: true },
      });
      if (!lokasiExists) {
        return NextResponse.json(
          { message: "Lokasi pelatihan tidak ditemukan atau sudah dihapus." },
          { status: 400 }
        );
      }
    }
    const mode = body.mode || "check";

    if (!programId) {
      return NextResponse.json(
        { message: "Program Pelatihan wajib dipilih." },
        { status: 400 }
      );
    }

    const selectedProgram = await prisma.proglatProgram.findUnique({
      where: { id: programId },
    });
    if (!selectedProgram || selectedProgram.deletedAt) {
      return NextResponse.json(
        { message: "Program Pelatihan lokal tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      );
    }

    // Jika mode === "check", periksa apakah ada versi yang lebih baru (di lokal atau API Kemnaker)
    if (mode === "check") {
      // 1. Cek di database lokal
      const localNewer = await prisma.proglatProgram.findFirst({
        where: {
          deletedAt: null,
          version: { gt: selectedProgram.version },
          ...(selectedProgram.code
            ? { code: { equals: selectedProgram.code, mode: "insensitive" } }
            : { title: { equals: selectedProgram.title, mode: "insensitive" } }),
        },
        orderBy: { version: "desc" },
        select: {
          id: true,
          code: true,
          title: true,
          version: true,
          totalModules: true,
          totalDuration: true,
          publishedAt: true,
        },
      });

      // 2. Cek di API Kemnaker Proglat (best-effort)
      let apiNewer: {
        id: string;
        code: string | null;
        title: string;
        version: number;
        totalModules: number;
        totalDuration: number;
        publishedAt: string | null;
      } | null = null;

      try {
        const searchKey = selectedProgram.code || selectedProgram.title;
        const apiRes = await searchProglatProgramsAjax(searchKey, 10);
        const match = apiRes.programs
          .filter((p) => {
            const sameCode =
              Boolean(selectedProgram.code && p.code) &&
              p.code!.trim().toLowerCase() ===
                selectedProgram.code!.trim().toLowerCase();
            const sameTitle =
              p.title.trim().toLowerCase() ===
              selectedProgram.title.trim().toLowerCase();
            return (sameCode || sameTitle) && (p.version || 1) > selectedProgram.version;
          })
          .sort((a, b) => (b.version || 1) - (a.version || 1))[0];

        if (match) {
          apiNewer = {
            id: match.id,
            code: match.code ?? null,
            title: match.title,
            version: match.version || 1,
            totalModules: match.total_modules,
            totalDuration: match.total_duration,
            publishedAt: match.published_at ?? null,
          };
        }
      } catch {
        // Jika API eksternal tidak terjangkau, cukup gunakan pengecekan lokal
      }

      // Pilih versi terbaru tertinggi antara lokal & API
      const localVer = localNewer?.version || 0;
      const apiVer = apiNewer?.version || 0;

      if (localVer > selectedProgram.version || apiVer > selectedProgram.version) {
        const useApi = apiVer > localVer && apiNewer !== null;
        return NextResponse.json({
          success: true,
          needsConfirmation: true,
          currentProgram: {
            id: selectedProgram.id,
            code: selectedProgram.code,
            title: selectedProgram.title,
            version: selectedProgram.version,
          },
          latestSource: useApi ? "api" : "local",
          latestProgram: useApi
            ? apiNewer
            : {
                id: localNewer!.id,
                code: localNewer!.code,
                title: localNewer!.title,
                version: localNewer!.version,
                totalModules: localNewer!.totalModules,
                totalDuration: localNewer!.totalDuration,
                publishedAt: localNewer!.publishedAt?.toISOString() ?? null,
              },
        });
      }
    }

    let targetProgramId = selectedProgram.id;

    // Jika user memilih menggunakan versi terbaru
    if (mode === "use_latest" && body.latestProgramId) {
      const latestId = body.latestProgramId.trim();
      const existingLatest = await prisma.proglatProgram.findUnique({
        where: { id: latestId },
      });

      if (existingLatest && !existingLatest.deletedAt) {
        targetProgramId = existingLatest.id;
      } else if (body.latestSource === "api") {
        // Sinkronkan program versi terbaru dari API Kemnaker ke lokal terlebih dahulu
        const searchKey = selectedProgram.code || selectedProgram.title;
        let detail = null;
        try {
          const apiRes = await searchProglatProgramsAjax(searchKey, 10);
          detail = apiRes.programs.find((p) => p.id === latestId) ?? null;
        } catch {
          return NextResponse.json(
            {
              message:
                "Saat ini tidak dapat mengambil versi terbaru dari web resmi Proglat Kemnaker karena layanan eksternal sedang bermasalah. Anda dapat tetap menggunakan versi lokal terlebih dahulu.",
            },
            { status: 502 }
          );
        }
        if (!detail) {
          return NextResponse.json(
            {
              message:
                "Data program versi terbaru tidak ditemukan pada web resmi Proglat Kemnaker. Silakan coba lagi atau gunakan versi lokal.",
            },
            { status: 502 }
          );
        }

        const publishedAtDate = detail.published_at
          ? new Date(detail.published_at)
          : null;

        await prisma.$transaction(async (tx) => {
          await tx.proglatProgram.upsert({
            where: { id: detail.id },
            create: {
              id: detail.id,
              category: "UNIT_SKKNI",
              code: detail.code ?? null,
              title: detail.title,
              totalModules: detail.program_topics.length || detail.total_modules,
              totalDuration:
                detail.program_topics.reduce((s, t) => s + (t.duration || 0), 0) ||
                detail.total_duration,
              type: detail.type ?? null,
              publishedAt:
                publishedAtDate && !isNaN(publishedAtDate.getTime())
                  ? publishedAtDate
                  : null,
              coverImage: detail.cover_image ?? null,
              downloadMaterialUri: detail.download_material_uri ?? null,
              vocationalName: detail.vocational_name ?? null,
              subVocationalName: detail.sub_vocational_name ?? null,
              status: detail.status ?? null,
              version: detail.version || 1,
              deletedAt: null,
              syncedAt: new Date(),
            },
            update: {
              code: detail.code ?? null,
              title: detail.title,
              totalModules: detail.program_topics.length || detail.total_modules,
              totalDuration:
                detail.program_topics.reduce((s, t) => s + (t.duration || 0), 0) ||
                detail.total_duration,
              type: detail.type ?? null,
              publishedAt:
                publishedAtDate && !isNaN(publishedAtDate.getTime())
                  ? publishedAtDate
                  : null,
              coverImage: detail.cover_image ?? null,
              downloadMaterialUri: detail.download_material_uri ?? null,
              vocationalName: detail.vocational_name ?? null,
              subVocationalName: detail.sub_vocational_name ?? null,
              status: detail.status ?? null,
              version: detail.version || 1,
              deletedAt: null,
              syncedAt: new Date(),
            },
          });

          await tx.proglatTopic.deleteMany({
            where: { programId: detail.id },
          });

          if (detail.program_topics.length > 0) {
            await tx.proglatTopic.createMany({
              data: detail.program_topics.map((t, idx) => ({
                id: t.id,
                programId: detail.id,
                code: t.code ?? null,
                title: t.title,
                duration: t.duration || 0,
                references: t.references ?? null,
                description: t.description ?? null,
                type: t.type ?? null,
                sortOrder: idx,
              })),
              skipDuplicates: true,
            });
          }
        });

        targetProgramId = detail.id;
      }
    }

    // Hitung index/kelas otomatis berdasarkan program + jenis pelatihan + tahun
    const maxKelasAgg = await prisma.paketPelatihanProgram.aggregate({
      _max: { kelas: true },
      where: {
        programId: targetProgramId,
        deletedAt: null,
        paketPelatihan: {
          jenisPelatihanId: paket.jenisPelatihanId,
          tahun: paket.tahun,
          deletedAt: null,
        },
      },
    });
    const nextKelas = (maxKelasAgg._max.kelas ?? 0) + 1;

    const created = await prisma.paketPelatihanProgram.create({
      data: {
        paketPelatihanId: id,
        programId: targetProgramId,
        kelas: nextKelas,
        lokasiPelatihanId,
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
            publishedAt: true,
          },
        },
        lokasiPelatihan: {
          select: {
            id: true,
            namaLokasi: true,
          },
        },
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "TAMBAH_PROGRAM_PAKET_PELATIHAN",
      modul: "PELATIHAN_PAKET",
      detail: `Menambahkan program "${created.program.title}" (v${created.program.version}) ke paket "${paket.jenisPelatihan.jenisPelatihan} - Batch ${paket.batch} (${paket.tahun})".`,
      dataSesudah: created,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      needsConfirmation: false,
      data: created,
      message: `Program "${created.program.title}" (v${created.program.version}) berhasil ditambahkan ke batch.`,
    });
  } catch (error) {
    console.error("[API PAKET PROGRAMS POST] Error:", error);
    return NextResponse.json(
      { message: "Gagal menambahkan program ke Paket Pelatihan." },
      { status: 500 }
    );
  }
}
