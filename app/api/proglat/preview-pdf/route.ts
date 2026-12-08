import { readFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { canUserAccessAnyProglat } from "@/lib/rbac";
import { getDecryptedSisnakerToken } from "@/lib/sisnaker-token";

const ALLOWED_PDF_PREFIXES = [
  "https://proglat-assets.kemnaker.go.id/",
  "https://api.kemnaker.go.id/",
  "https://proglat.kemnaker.go.id/",
];

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessAnyProglat(
    session.user.id,
    session.user.role
  );
  if (!allowed) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const rawUrl = req.nextUrl.searchParams.get("url")?.trim() || "";
  const isDownload = req.nextUrl.searchParams.get("download") === "1";

  if (rawUrl.startsWith("local:")) {
    const safeBase = path.basename(rawUrl.slice("local:".length).trim());
    if (!safeBase || !safeBase.endsWith(".pdf")) {
      return NextResponse.json(
        { message: "Nama file PDF lokal tidak valid." },
        { status: 400 }
      );
    }
    try {
      const buffer = await readFile(
        path.join(process.cwd(), "storage", "proglat-pdfs", safeBase)
      );
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="program-pelatihan.pdf"`,
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch {
      return NextResponse.json(
        { message: "File PDF lokal tidak ditemukan." },
        { status: 404 }
      );
    }
  }

  if (
    !rawUrl ||
    !ALLOWED_PDF_PREFIXES.some((prefix) => rawUrl.startsWith(prefix))
  ) {
    return NextResponse.json(
      { message: "Tautan dokumen PDF tidak valid." },
      { status: 400 }
    );
  }

  try {
    const headers: Record<string, string> = { Accept: "application/pdf,*/*" };
    if (rawUrl.startsWith("https://api.kemnaker.go.id/")) {
      const tokenRes = await getDecryptedSisnakerToken();
      if (tokenRes.ok) {
        headers.Authorization = `Bearer ${tokenRes.token}`;
      }
    }

    const upstream = await fetch(rawUrl, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { message: `Gagal mengambil PDF (HTTP ${upstream.status}).` },
        { status: 502 }
      );
    }

    const buffer = await upstream.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="program-pelatihan.pdf"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error("[API PROGLAT PREVIEW PDF] Error:", error);
    return NextResponse.json(
      { message: "Gagal memuat pratinjau dokumen PDF." },
      { status: 502 }
    );
  }
}
