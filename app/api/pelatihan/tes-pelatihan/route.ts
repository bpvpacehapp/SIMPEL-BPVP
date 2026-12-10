import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";

export async function POST(req: NextRequest) {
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

  const body = (await req.json()) as {
    paketPelatihanId?: string;
    durasiMenit?: number;
  };

  const paketPelatihanId = body.paketPelatihanId?.trim();
  if (!paketPelatihanId) {
    return NextResponse.json(
      { message: "Pilih paket pelatihan terlebih dahulu." },
      { status: 400 }
    );
  }

  const existing = await prisma.tesPelatihanConfig.findUnique({
    where: { paketPelatihanId },
  });
  if (existing) {
    return NextResponse.json(
      { message: "Paket pelatihan ini sudah ditambahkan ke daftar Tes Pelatihan." },
      { status: 409 }
    );
  }

  const created = await prisma.tesPelatihanConfig.create({
    data: {
      paketPelatihanId,
      isActive: false,
      durasiMenit:
        typeof body.durasiMenit === "number" && body.durasiMenit > 0
          ? Math.round(body.durasiMenit)
          : 60,
      updatedById: session.user.id,
    },
  });

  return NextResponse.json(
    {
      message: "Paket pelatihan berhasil ditambahkan ke menu Tes Pelatihan.",
      data: created,
    },
    { status: 201 }
  );
}
