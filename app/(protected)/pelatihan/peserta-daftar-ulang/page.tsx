import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import {
  PesertaDaftarUlangClient,
  type DaftarUlangPaketRow,
} from "@/components/pelatihan/PesertaDaftarUlangClient";

export default async function PesertaDaftarUlangPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  const [pakets, jenisList] = await Promise.all([
    prisma.paketPelatihan.findMany({
      where: {
        deletedAt: null,
        jenisPelatihan: { deletedAt: null },
      },
      include: {
        jenisPelatihan: {
          select: { id: true, jenisPelatihan: true },
        },
        _count: {
          select: {
            programs: { where: { deletedAt: null } },
            pesertaDaftarUlang: { where: { deletedAt: null } },
          },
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

  const serializedPakets: DaftarUlangPaketRow[] = pakets.map((p) => ({
    id: p.id,
    tahun: p.tahun,
    batch: p.batch,
    jenisPelatihanId: p.jenisPelatihanId,
    jenisPelatihanNama: p.jenisPelatihan.jenisPelatihan,
    tglMulaiDaftarUlang: p.tglMulaiDaftarUlang.toISOString(),
    tglAkhirDaftarUlang: p.tglAkhirDaftarUlang.toISOString(),
    tglMulaiPelatihan: p.tglMulaiPelatihan.toISOString(),
    membutuhkanAssesment: p.membutuhkanAssesment,
    assesmentWajib: p.assesmentWajib,
    totalPrograms: p._count.programs,
    totalSyncedPeserta: p._count.pesertaDaftarUlang,
  }));

  return (
    <PesertaDaftarUlangClient
      pakets={serializedPakets}
      jenisOptions={jenisList.map((j) => ({
        value: j.id,
        label: j.jenisPelatihan,
      }))}
    />
  );
}
