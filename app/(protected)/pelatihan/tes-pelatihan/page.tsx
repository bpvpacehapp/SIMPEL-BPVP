import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { toRoman } from "@/lib/training-schedule";
import {
  TesPelatihanClient,
  type TesPelatihanPaketRow,
} from "@/components/pelatihan/TesPelatihanClient";

export default async function TesPelatihanPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.tes_pelatihan"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  const [configs, allPakets, jenisList] = await Promise.all([
    prisma.tesPelatihanConfig.findMany({
      where: {
        deletedAt: null,
        paketPelatihan: {
          deletedAt: null,
          jenisPelatihan: { deletedAt: null },
        },
      },
      include: {
        paketPelatihan: {
          include: {
            jenisPelatihan: {
              select: { id: true, jenisPelatihan: true },
            },
            _count: {
              select: {
                tesQuestions: { where: { deletedAt: null } },
                tesSubmissions: { where: { deletedAt: null } },
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.paketPelatihan.findMany({
      where: {
        deletedAt: null,
        jenisPelatihan: { deletedAt: null },
      },
      include: {
        jenisPelatihan: {
          select: { id: true, jenisPelatihan: true },
        },
      },
      orderBy: [{ tahun: "desc" }, { batch: "asc" }, { createdAt: "desc" }],
    }),
    prisma.jenisPelatihan.findMany({
      where: { deletedAt: null },
      select: { id: true, jenisPelatihan: true },
      orderBy: { jenisPelatihan: "asc" },
    }),
  ]);

  const configuredIds = new Set(configs.map((c) => c.paketPelatihanId));

  const serialized: TesPelatihanPaketRow[] = configs.map((c) => ({
    id: c.paketPelatihan.id,
    tahun: c.paketPelatihan.tahun,
    batch: c.paketPelatihan.batch,
    jenisPelatihanId: c.paketPelatihan.jenisPelatihanId,
    jenisPelatihanNama: c.paketPelatihan.jenisPelatihan.jenisPelatihan,
    isActive: c.isActive,
    durasiMenit: c.durasiMenit,
    waktuMulai: c.waktuMulai?.toISOString() ?? null,
    waktuSelesai: c.waktuSelesai?.toISOString() ?? null,
    totalSoal: c.paketPelatihan._count.tesQuestions,
    totalPeserta: c.paketPelatihan._count.tesSubmissions,
  }));

  const availablePaketOptions = allPakets
    .filter((p) => !configuredIds.has(p.id))
    .map((p) => ({
      value: p.id,
      label: `${p.jenisPelatihan.jenisPelatihan} — Batch ${toRoman(p.batch)} (${p.tahun})`,
    }));

  return (
    <TesPelatihanClient
      initialPakets={serialized}
      availablePaketOptions={availablePaketOptions}
      jenisOptions={jenisList.map((j) => ({
        value: j.id,
        label: j.jenisPelatihan,
      }))}
    />
  );
}
