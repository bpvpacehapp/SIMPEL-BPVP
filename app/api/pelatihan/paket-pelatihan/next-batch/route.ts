import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const jenisPelatihanId = sp.get("jenisPelatihanId")?.trim() || "";
  const tahun = Number(sp.get("tahun") || new Date().getFullYear()) || new Date().getFullYear();

  if (!jenisPelatihanId) {
    return NextResponse.json({ nextBatch: 1 });
  }

  const highest = await prisma.paketPelatihan.findFirst({
    where: {
      jenisPelatihanId,
      tahun,
      deletedAt: null,
    },
    orderBy: {
      batch: "desc",
    },
    select: {
      batch: true,
    },
  });

  const nextBatch = (highest?.batch || 0) + 1;

  return NextResponse.json({
    success: true,
    nextBatch,
  });
}
