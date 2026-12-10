import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  PUBLIC_API_CORS_HEADERS,
  verifyExternalApiKey,
} from "@/lib/public-paket-api";
import { toRoman } from "@/lib/training-schedule";

const CORS_HEADERS = {
  ...PUBLIC_API_CORS_HEADERS,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const authError = verifyExternalApiKey(req);
  if (authError) return authError;

  try {
    const sp = req.nextUrl.searchParams;
    const paketId = sp.get("paketId")?.trim() || "";
    const mode = sp.get("mode")?.trim() || "";

    if (paketId && mode === "questions") {
      const questions = await prisma.tesPelatihanQuestion.findMany({
        where: { paketPelatihanId: paketId, deletedAt: null },
        orderBy: { nomor: "asc" },
      });

      return NextResponse.json(
        {
          success: true,
          data: questions.map((q) => ({
            id: q.nomor,
            number: q.nomor,
            question: q.pertanyaan,
            options: {
              A: q.opsiA,
              B: q.opsiB,
              C: q.opsiC,
              D: q.opsiD,
            },
            correctAnswer: q.kunciJawaban,
          })),
        },
        { headers: CORS_HEADERS }
      );
    }

    const pakets = await prisma.paketPelatihan.findMany({
      where: {
        deletedAt: null,
        jenisPelatihan: { deletedAt: null },
        tesConfig: {
          is: {
            isActive: true,
            deletedAt: null,
          },
        },
      },
      include: {
        jenisPelatihan: { select: { id: true, jenisPelatihan: true } },
        tesConfig: true,
        programs: {
          where: {
            deletedAt: null,
            program: { deletedAt: null },
          },
          include: {
            program: {
              select: { id: true, title: true, code: true },
            },
            lokasiPelatihan: {
              select: { id: true, namaLokasi: true },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        _count: {
          select: {
            tesQuestions: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: [{ tahun: "desc" }, { batch: "asc" }, { createdAt: "desc" }],
    });

    const data = pakets.map((p) => ({
      id: p.id,
      namaPaket: `${p.jenisPelatihan.jenisPelatihan} - Batch ${toRoman(p.batch)} (${p.tahun})`,
      tahun: p.tahun,
      batch: p.batch,
      jenisPelatihan: p.jenisPelatihan,
      isActive: p.tesConfig?.isActive ?? false,
      totalSoal: p._count.tesQuestions,
      hasQuestions: p._count.tesQuestions > 0,
      durasiMenit: p.tesConfig?.durasiMenit ?? 60,
      waktuMulai: p.tesConfig?.waktuMulai?.toISOString() ?? null,
      waktuSelesai: p.tesConfig?.waktuSelesai?.toISOString() ?? null,
      programs: p.programs.map((lp) => ({
        id: lp.id,
        programId: lp.programId,
        namaProgram: `${lp.program.title}${lp.kelas > 1 ? ` (Kelas ${toRoman(lp.kelas)})` : ""}`,
        kelas: lp.kelas,
        lokasi: lp.lokasiPelatihan?.namaLokasi ?? null,
      })),
    }));

    return NextResponse.json(
      { success: true, total: data.length, data },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[PUBLIC TES PELATIHAN GET] Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal mengambil data tes pelatihan." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const authError = verifyExternalApiKey(req);
  if (authError) return authError;

  try {
    const body = (await req.json()) as {
      submittedAt?: string;
      paketPelatihan?: { id?: string };
      peserta?: {
        nik?: string;
        namaLengkap?: string;
        jenisKelamin?: string;
        tempatLahir?: string;
        tanggalLahir?: string;
        alamat?: string;
        nomorWhatsapp?: string;
        emailSiapKerja?: string;
        kodePendaftaranSiapKerja?: string;
        pendidikanTerakhir?: string;
        sedangMenempuhPendidikan?: string;
      };
      hasilTes?: {
        totalSoal?: number;
        dijawab?: number;
        benar?: number;
        salah?: number;
        tidakDijawab?: number;
        nilaiAkhir?: number;
      };
      jawaban?: unknown;
    };

    const paketId = body.paketPelatihan?.id?.trim();
    if (!paketId || !body.peserta?.nik || !body.peserta?.namaLengkap) {
      return NextResponse.json(
        { success: false, message: "Payload peserta atau paket tidak lengkap." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const menempuhPendidikan = String(
      body.peserta.sedangMenempuhPendidikan || ""
    )
      .toLowerCase()
      .startsWith("ya");

    const saved = await prisma.tesPelatihanSubmission.create({
      data: {
        paketPelatihanId: paketId,
        nik: body.peserta.nik,
        namaLengkap: body.peserta.namaLengkap,
        jenisKelamin: body.peserta.jenisKelamin || "-",
        tempatLahir: body.peserta.tempatLahir || "-",
        tanggalLahir: body.peserta.tanggalLahir || "-",
        alamat: body.peserta.alamat || "-",
        nomorWhatsapp: body.peserta.nomorWhatsapp || "-",
        emailSiapKerja: body.peserta.emailSiapKerja || "-",
        kodePendaftaranSiapKerja:
          body.peserta.kodePendaftaranSiapKerja || "-",
        pendidikanTerakhir: body.peserta.pendidikanTerakhir || "-",
        menempuhPendidikan,
        totalSoal: body.hasilTes?.totalSoal ?? 50,
        dijawab: body.hasilTes?.dijawab ?? 0,
        benar: body.hasilTes?.benar ?? 0,
        salah: body.hasilTes?.salah ?? 0,
        tidakDijawab: body.hasilTes?.tidakDijawab ?? 0,
        nilaiAkhir: body.hasilTes?.nilaiAkhir ?? 0,
        jawabanJson: (body.jawaban ?? []) as object,
        submittedAt: body.submittedAt ? new Date(body.submittedAt) : new Date(),
      },
    });

    return NextResponse.json(
      { success: true, id: saved.id },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error("[PUBLIC TES PELATIHAN POST] Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal menyimpan hasil tes peserta." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
