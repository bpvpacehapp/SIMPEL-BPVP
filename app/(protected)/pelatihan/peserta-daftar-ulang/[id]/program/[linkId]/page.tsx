import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { PesertaDaftarUlangProgramClient } from "@/components/pelatihan/PesertaDaftarUlangProgramClient";

export default async function PesertaDaftarUlangProgramPage({
  params,
}: {
  params: Promise<{ id: string; linkId: string }>;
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

  const { id, linkId } = await params;

  const link = await prisma.paketPelatihanProgram.findFirst({
    where: {
      id: linkId,
      paketPelatihanId: id,
      deletedAt: null,
      paketPelatihan: { deletedAt: null },
      program: { deletedAt: null },
    },
    include: {
      paketPelatihan: {
        include: {
          jenisPelatihan: { select: { jenisPelatihan: true } },
        },
      },
      program: {
        select: {
          id: true,
          code: true,
          title: true,
          version: true,
          vocationalName: true,
          totalDuration: true,
        },
      },
      lokasiPelatihan: {
        select: { namaLokasi: true },
      },
    },
  });

  if (!link) {
    notFound();
  }

  return (
    <PesertaDaftarUlangProgramClient
      userRole={session.user.role}
      paket={{
        id: link.paketPelatihan.id,
        tahun: link.paketPelatihan.tahun,
        batch: link.paketPelatihan.batch,
        jenisPelatihanNama: link.paketPelatihan.jenisPelatihan.jenisPelatihan,
        membutuhkanAssesment: link.paketPelatihan.membutuhkanAssesment,
        assesmentWajib: link.paketPelatihan.assesmentWajib,
      }}
      programLink={{
        id: link.id,
        kelas: link.kelas,
        code: link.program.code,
        title: link.program.title,
        vocationalName: link.program.vocationalName,
        totalDuration: link.program.totalDuration,
        lokasiNama: link.lokasiPelatihan?.namaLokasi || "BPVP Banda Aceh",
        sisnakerTrainingId: link.sisnakerTrainingId ?? null,
      }}
    />
  );
}
