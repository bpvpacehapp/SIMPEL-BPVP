import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canUserAccessMenu } from "@/lib/rbac";

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "administrasi.proglat"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengunggah dokumen PDF program." },
      { status: 403 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { message: "File PDF tidak ditemukan dalam permintaan." },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json(
        { message: "Hanya file berformat PDF yang diperbolehkan." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { message: "Ukuran file PDF maksimal 15 MB." },
        { status: 400 }
      );
    }

    const dir = path.join(process.cwd(), "storage", "proglat-pdfs");
    await mkdir(dir, { recursive: true });

    const storedName = `${randomUUID()}.pdf`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(dir, storedName), buffer);

    return NextResponse.json({
      success: true,
      uri: `local:${storedName}`,
      fileName: file.name,
      size: file.size,
    });
  } catch (error) {
    console.error("[UPLOAD PROGLAT PDF] Error:", error);
    return NextResponse.json(
      { message: "Gagal mengunggah dokumen PDF program." },
      { status: 500 }
    );
  }
}
