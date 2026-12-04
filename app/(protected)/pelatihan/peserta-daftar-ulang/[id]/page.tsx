import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import {
  PesertaDaftarUlangPaketClient,
  type DaftarUlangPaketProgramRow,
} from "@/components/pelatihan/PesertaDaftarUlangPaketClient";

export default async function PesertaDaftarUlangPaketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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

  const { id } = await params;

  const [paket, programs] = await Promise.all([
    prisma.paketPelatihan.findFirst({
      where: { id, deletedAt: null },
      include: {
        jenisPelatihan: { select: { id: true, jenisPelatihan: true } },
      },
    }),
    prisma.paketPelatihanProgram.findMany({
      where: {
        paketPelatihanId: id,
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
            totalDuration: true,
            vocationalName: true,
          },
        },
        lokasiPelatihan: {
          select: { id: true, namaLokasi: true },
        },
        _count: {
          select: {
            pesertaDaftarUlang: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  if (!paket) {
    notFound();
  }

  const serializedPrograms: DaftarUlangPaketProgramRow[] = programs.map(
    (lp) => ({
      id: lp.id,
      programId: lp.programId,
      kelas: lp.kelas,
      code: lp.program.code,
      title: lp.program.title,
      version: lp.program.version,
      totalDuration: lp.program.totalDuration,
      vocationalName: lp.program.vocationalName,
      lokasiNama: lp.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh",
      tglMulaiPelatihan: (
        lp.tglMulaiPelatihan ?? paket.tglMulaiPelatihan
      ).toISOString(),
      totalSyncedPeserta: lp._count.pesertaDaftarUlang,
    })
  );

  return (
    <PesertaDaftarUlangPaketClient
      userRole={session.user.role}
      paket={{
        id: paket.id,
        tahun: paket.tahun,
        batch: paket.batch,
        jenisPelatihanNama: paket.jenisPelatihan.jenisPelatihan,
        tglMulaiDaftarUlang: paket.tglMulaiDaftarUlang.toISOString(),
        tglAkhirDaftarUlang: paket.tglAkhirDaftarUlang.toISOString(),
        tglMulaiPelatihan: paket.tglMulaiPelatihan.toISOString(),
        membutuhkanAssesment: paket.membutuhkanAssesment,
        assesmentWajib: paket.assesmentWajib,
      }}
      programs={serializedPrograms}
    />
  );
}
