import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { fetchSimpegHariLibur, type HariLiburItem } from "@/lib/hari-libur";
import { toExternalApiFriendlyMessage } from "@/lib/error-messages";
import {
  PaketPelatihanDetailClient,
  type LinkedPaketProgram,
  type LocalProglatOption,
} from "@/components/pelatihan/PaketPelatihanDetailClient";
import type { PaketPelatihanRecord } from "@/components/pelatihan/PaketPelatihanModal";

export default async function PaketPelatihanDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login");
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.paket_pelatihan"
  );
  if (!allowed) {
    redirect("/dashboard");
  }

  const { id } = await props.params;

  let initialHolidays: HariLiburItem[] = [];
  let initialHolidayError: string | null = null;

  const [
    paket,
    linkedPrograms,
    localPrograms,
    jenisList,
    simpegUsers,
    outsourcingInstrukturs,
    lokasiPelatihanList,
  ] = await Promise.all([
    prisma.paketPelatihan.findUnique({
      where: { id },
      include: {
        jenisPelatihan: {
          select: { id: true, jenisPelatihan: true },
        },
      },
    }),
    prisma.paketPelatihanProgram.findMany({
      where: { paketPelatihanId: id, deletedAt: null },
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
    }),
    prisma.proglatProgram.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        code: true,
        title: true,
        version: true,
        totalModules: true,
        totalDuration: true,
        type: true,
        publishedAt: true,
      },
      orderBy: [{ title: "asc" }, { version: "desc" }],
    }),
    prisma.jenisPelatihan.findMany({
      where: { deletedAt: null },
      select: { id: true, jenisPelatihan: true },
      orderBy: { jenisPelatihan: "asc" },
    }),
    prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        nama: true,
        nip: true,
        jabatan: true,
        unitKerja: true,
      },
      orderBy: { nama: "asc" },
    }),
    prisma.instrukturOutsourcing.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        namaLengkap: true,
        nik: true,
        asalInstansi: true,
      },
      orderBy: { namaLengkap: "asc" },
    }),
    prisma.lokasiPelatihan.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        namaLokasi: true,
        kabupatenNama: true,
      },
      orderBy: { namaLokasi: "asc" },
    }),
  ]);

  try {
    const liburRes = await fetchSimpegHariLibur(null);
    initialHolidays = liburRes.data;
  } catch (error) {
    initialHolidayError = toExternalApiFriendlyMessage(
      error,
      "layanan data hari libur SIMPEG"
    );
  }

  if (!paket) {
    notFound();
  }

  const serializedPaket: PaketPelatihanRecord = {
    id: paket.id,
    jenisPelatihanId: paket.jenisPelatihanId,
    jenisPelatihan: paket.jenisPelatihan,
    tahun: paket.tahun,
    batch: paket.batch,
    tglMulaiPendaftaran: paket.tglMulaiPendaftaran.toISOString(),
    tglAkhirPendaftaran: paket.tglAkhirPendaftaran.toISOString(),
    jenisTes: paket.jenisTes,
    tesSekaligus: paket.tesSekaligus,
    tglMulaiTesTulis: paket.tglMulaiTesTulis?.toISOString() ?? null,
    tglAkhirTesTulis: paket.tglAkhirTesTulis?.toISOString() ?? null,
    tglMulaiTesWawancara: paket.tglMulaiTesWawancara?.toISOString() ?? null,
    tglAkhirTesWawancara: paket.tglAkhirTesWawancara?.toISOString() ?? null,
    tglPengumuman: paket.tglPengumuman.toISOString(),
    tglMulaiDaftarUlang: paket.tglMulaiDaftarUlang.toISOString(),
    tglAkhirDaftarUlang: paket.tglAkhirDaftarUlang.toISOString(),
    tglMulaiPelatihan: paket.tglMulaiPelatihan.toISOString(),
    jamPelatihanPerHari: paket.jamPelatihanPerHari,
    sabtuMasuk: paket.sabtuMasuk,
    membutuhkanAssesment: paket.membutuhkanAssesment,
    assesmentWajib: paket.assesmentWajib,
    deletedAt: paket.deletedAt?.toISOString() ?? null,
    createdAt: paket.createdAt.toISOString(),
    updatedAt: paket.updatedAt.toISOString(),
  };

  const serializedLinks: LinkedPaketProgram[] = linkedPrograms.map((lp) => ({
    id: lp.id,
    paketPelatihanId: lp.paketPelatihanId,
    programId: lp.programId,
    kelas: lp.kelas ?? 1,
    lokasiPelatihanId: lp.lokasiPelatihanId ?? null,
    lokasiPelatihan: lp.lokasiPelatihan ?? null,
    sisnakerTrainingId: lp.sisnakerTrainingId ?? null,
    tglMulaiPelatihan: lp.tglMulaiPelatihan?.toISOString() ?? null,
    sabtuMasuk: lp.sabtuMasuk ?? null,
    customMasukDates: lp.customMasukDates ?? [],
    customLiburDates: lp.customLiburDates ?? [],
    customOnlineDates: lp.customOnlineDates ?? [],
    customOfflineDates: lp.customOfflineDates ?? [],
    createdAt: lp.createdAt.toISOString(),
    program: {
      ...lp.program,
      publishedAt: lp.program.publishedAt?.toISOString() ?? null,
    },
    instrukturs: lp.instrukturs.map((inst) => ({
      id: inst.id,
      source: inst.source,
      peran: inst.peran,
      userId: inst.userId,
      outsourcingId: inst.outsourcingId,
      user: inst.user,
      outsourcing: inst.outsourcing,
    })),
  }));

  const serializedOptions: LocalProglatOption[] = localPrograms.map((p) => ({
    ...p,
    publishedAt: p.publishedAt?.toISOString() ?? null,
  }));

  const simpegUserOptions = simpegUsers.map((u) => ({
    value: u.id,
    label: `${u.nama}${u.nip ? ` (${u.nip})` : ""}${
      u.jabatan ? ` - ${u.jabatan}` : ""
    }`,
  }));

  const outsourcingOptions = outsourcingInstrukturs.map((o) => ({
    value: o.id,
    label: `${o.namaLengkap}${
      o.asalInstansi ? ` — ${o.asalInstansi}` : ""
    }`,
  }));

  const lokasiOptions = lokasiPelatihanList.map((lok) => ({
    value: lok.id,
    label: lok.namaLokasi,
    subLabel: lok.kabupatenNama,
  }));

  return (
    <PaketPelatihanDetailClient
      userRole={session.user.role}
      paket={serializedPaket}
      initialPrograms={serializedLinks}
      localProglatOptions={serializedOptions}
      jenisOptions={jenisList.map((j) => ({
        value: j.id,
        label: j.jenisPelatihan,
      }))}
      simpegUserOptions={simpegUserOptions}
      outsourcingOptions={outsourcingOptions}
      lokasiOptions={lokasiOptions}
      initialHolidays={initialHolidays}
      initialHolidayError={initialHolidayError}
    />
  );
}
