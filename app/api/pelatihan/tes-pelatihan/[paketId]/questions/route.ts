import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";

interface QuestionInput {
  nomor: number;
  pertanyaan: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  kunciJawaban: string;
}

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
  const questions = await prisma.tesPelatihanQuestion.findMany({
    where: { paketPelatihanId: paketId, deletedAt: null },
    orderBy: { nomor: "asc" },
  });

  return NextResponse.json({ data: questions });
}

export async function POST(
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
  const body = (await req.json()) as { questions?: QuestionInput[] };
  const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

  if (rawQuestions.length === 0) {
    return NextResponse.json(
      { message: "Daftar soal tidak boleh kosong." },
      { status: 400 }
    );
  }

  const normalized = rawQuestions.map((q, idx) => ({
    paketPelatihanId: paketId,
    nomor: Number(q.nomor) > 0 ? Number(q.nomor) : idx + 1,
    pertanyaan: String(q.pertanyaan || "").trim(),
    opsiA: String(q.opsiA || "").trim(),
    opsiB: String(q.opsiB || "").trim(),
    opsiC: String(q.opsiC || "").trim(),
    opsiD: String(q.opsiD || "").trim(),
    kunciJawaban: String(q.kunciJawaban || "A")
      .trim()
      .toUpperCase()
      .slice(0, 1),
  }));

  const invalid = normalized.find(
    (q) =>
      !q.pertanyaan ||
      !q.opsiA ||
      !q.opsiB ||
      !q.opsiC ||
      !q.opsiD ||
      !["A", "B", "C", "D"].includes(q.kunciJawaban)
  );
  if (invalid) {
    return NextResponse.json(
      {
        message: `Soal nomor ${invalid.nomor} tidak lengkap atau kunci jawaban bukan A/B/C/D.`,
      },
      { status: 400 }
    );
  }

  await prisma.$transaction([
    prisma.tesPelatihanQuestion.updateMany({
      where: { paketPelatihanId: paketId, deletedAt: null },
      data: { deletedAt: new Date() },
    }),
    prisma.tesPelatihanQuestion.createMany({
      data: normalized,
    }),
  ]);

  const cfUrl = process.env.CLOUDFLARE_TES_API_URL?.trim();
  if (cfUrl) {
    try {
      await fetch(`${cfUrl.replace(/\/$/, "")}/api/admin/sync-questions`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.CLOUDFLARE_TES_API_KEY
            ? { "x-api-key": process.env.CLOUDFLARE_TES_API_KEY }
            : {}),
        },
        body: JSON.stringify({
          paketPelatihanId: paketId,
          questions: normalized.map((q) => ({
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
        }),
      });
    } catch (err) {
      console.warn("[TES PELATIHAN QUESTIONS] Sync Cloudflare gagal:", err);
    }
  }

  return NextResponse.json({
    message: `${normalized.length} soal berhasil disimpan.`,
    total: normalized.length,
  });
}
