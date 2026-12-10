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
  const rows = await prisma.tesPelatihanSubmission.findMany({
    where: { paketPelatihanId: paketId, deletedAt: null },
    orderBy: { submittedAt: "desc" },
  });

  return NextResponse.json({
    data: rows.map((r) => ({
      id: r.id,
      nik: r.nik,
      namaLengkap: r.namaLengkap,
      jenisKelamin: r.jenisKelamin,
      tempatLahir: r.tempatLahir,
      tanggalLahir: r.tanggalLahir,
      alamat: r.alamat,
      nomorWhatsapp: r.nomorWhatsapp,
      emailSiapKerja: r.emailSiapKerja,
      kodePendaftaranSiapKerja: r.kodePendaftaranSiapKerja,
      pendidikanTerakhir: r.pendidikanTerakhir,
      menempuhPendidikan: r.menempuhPendidikan,
      totalSoal: r.totalSoal,
      dijawab: r.dijawab,
      benar: r.benar,
      salah: r.salah,
      tidakDijawab: r.tidakDijawab,
      nilaiAkhir: r.nilaiAkhir,
      jawabanJson: r.jawabanJson,
      submittedAt: r.submittedAt.toISOString(),
    })),
  });
}
