import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { TesPelatihanDetailClient } from "@/components/pelatihan/TesPelatihanDetailClient";

export default async function TesPelatihanDetailPage(context: {
  params: Promise<{ paketId: string }>;
}) {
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

  const { paketId } = await context.params;

  const paket = await prisma.paketPelatihan.findFirst({
    where: {
      id: paketId,
      deletedAt: null,
      jenisPelatihan: { deletedAt: null },
    },
    include: {
      jenisPelatihan: {
        select: { id: true, jenisPelatihan: true },
      },
      tesConfig: true,
      tesQuestions: {
        where: { deletedAt: null },
        orderBy: { nomor: "asc" },
      },
      tesSubmissions: {
        where: { deletedAt: null },
        orderBy: { submittedAt: "desc" },
      },
    },
  });

  if (!paket) {
    notFound();
  }

  return (
    <TesPelatihanDetailClient
      paket={{
        id: paket.id,
        tahun: paket.tahun,
        batch: paket.batch,
        jenisPelatihanNama: paket.jenisPelatihan.jenisPelatihan,
        isActive: paket.tesConfig?.isActive ?? false,
        durasiMenit: paket.tesConfig?.durasiMenit ?? 60,
        waktuMulai: paket.tesConfig?.waktuMulai?.toISOString() ?? null,
        waktuSelesai: paket.tesConfig?.waktuSelesai?.toISOString() ?? null,
      }}
      initialQuestions={paket.tesQuestions.map((q) => ({
        nomor: q.nomor,
        pertanyaan: q.pertanyaan,
        opsiA: q.opsiA,
        opsiB: q.opsiB,
        opsiC: q.opsiC,
        opsiD: q.opsiD,
        kunciJawaban: q.kunciJawaban,
      }))}
      initialParticipants={paket.tesSubmissions.map((s) => ({
        id: s.id,
        nik: s.nik,
        namaLengkap: s.namaLengkap,
        jenisKelamin: s.jenisKelamin,
        tempatLahir: s.tempatLahir,
        tanggalLahir: s.tanggalLahir,
        alamat: s.alamat,
        nomorWhatsapp: s.nomorWhatsapp,
        emailSiapKerja: s.emailSiapKerja,
        kodePendaftaranSiapKerja: s.kodePendaftaranSiapKerja,
        pendidikanTerakhir: s.pendidikanTerakhir,
        menempuhPendidikan: s.menempuhPendidikan,
        totalSoal: s.totalSoal,
        dijawab: s.dijawab,
        benar: s.benar,
        salah: s.salah,
        tidakDijawab: s.tidakDijawab,
        nilaiAkhir: s.nilaiAkhir,
        jawabanJson: Array.isArray(s.jawabanJson)
          ? (s.jawabanJson as Array<{
              no: number;
              idSoal: number;
              jawaban: string | null;
              benar: boolean;
              poin: number;
            }>)
          : [],
        submittedAt: s.submittedAt.toISOString(),
      }))}
    />
  );
}
