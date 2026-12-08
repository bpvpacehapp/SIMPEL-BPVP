import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserAccessMenu } from "@/lib/rbac";
import { catatLogAktivitas, extractClientIp } from "@/lib/audit";
import { decryptSecretToken, encryptSecretToken } from "@/lib/token-crypto";
import {
  fetchDaftarUlangPeserta,
  type DaftarUlangSubmissionItem,
} from "@/lib/daftar-ulang-api";
import { upsertPesertaFromSubmission } from "@/lib/peserta-daftar-ulang-sync";

const SISNAKER_TOKEN_KEY = "kemnaker_sisnaker_bearer";

/**
 * Ekstraksi fleksibel seluruh NIK & Email dari payload API Kemnaker
 * (mendukung berbagai bentuk pembungkus JSON tanpa bergantung pada 1 struktur saja).
 */
function extractNikAndEmailsFromPayload(payload: unknown): {
  nikSet: Set<string>;
  emailSet: Set<string>;
  totalTrainees: number;
} {
  const nikSet = new Set<string>();
  const emailSet = new Set<string>();
  let objectWithIdentityCount = 0;

  const visit = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      let hasIdentity = false;

      for (const [rawKey, val] of Object.entries(obj)) {
        const key = rawKey.toLowerCase();
        if (typeof val === "string" || typeof val === "number") {
          const strVal = String(val).trim();
          if (!strVal) continue;

          if (
            key === "nik" ||
            key === "identity_number" ||
            key === "no_ktp" ||
            key === "id_number"
          ) {
            nikSet.add(strVal);
            hasIdentity = true;
          } else if (key === "email" || key === "user_email") {
            emailSet.add(strVal.toLowerCase());
            hasIdentity = true;
          }
        } else if (val && typeof val === "object") {
          visit(val);
        }
      }

      if (hasIdentity) {
        objectWithIdentityCount += 1;
      }
    }
  };

  visit(payload);
  return {
    nikSet,
    emailSet,
    totalTrainees: objectWithIdentityCount,
  };
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const record = await prisma.integrationToken.findUnique({
    where: { key: SISNAKER_TOKEN_KEY },
    select: { updatedAt: true },
  });

  return NextResponse.json({
    success: true,
    hasToken: Boolean(record),
    updatedAt: record?.updatedAt.toISOString() ?? null,
  });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin mengatur token SISNAKER." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { token?: string };
    const rawToken = String(body.token || "")
      .replace(/^Bearer\s+/i, "")
      .trim();

    if (!rawToken || rawToken.length < 20) {
      return NextResponse.json(
        { message: "Bearer Token SISNAKER tidak valid atau terlalu pendek." },
        { status: 400 }
      );
    }

    const encryptedValue = encryptSecretToken(rawToken);
    const saved = await prisma.integrationToken.upsert({
      where: { key: SISNAKER_TOKEN_KEY },
      create: {
        key: SISNAKER_TOKEN_KEY,
        encryptedValue,
        updatedById: session.user.id,
      },
      update: {
        encryptedValue,
        updatedById: session.user.id,
      },
    });

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "UPDATE_TOKEN_SISNAKER",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: "Memperbarui Bearer Token API SISNAKER Kemnaker (terenkripsi).",
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      hasToken: true,
      updatedAt: saved.updatedAt.toISOString(),
      message: "Bearer Token SISNAKER berhasil disimpan dengan aman.",
    });
  } catch (error) {
    console.error("[PUT TOKEN SISNAKER] Error:", error);
    return NextResponse.json(
      { message: "Gagal menyimpan Bearer Token SISNAKER." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const allowed = await canUserAccessMenu(
    session.user.id,
    session.user.role,
    "pelatihan.peserta_daftar_ulang"
  );
  if (!allowed || session.user.role === "USER") {
    return NextResponse.json(
      { message: "Anda tidak memiliki izin menjalankan Sinkron SISNAKER." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      paketPelatihanId?: string;
      paketPelatihanProgramId?: string;
    };

    const paketPelatihanId = body.paketPelatihanId?.trim() || "";
    const paketPelatihanProgramId =
      body.paketPelatihanProgramId?.trim() || "";

    if (!paketPelatihanId || !paketPelatihanProgramId) {
      return NextResponse.json(
        { message: "paketPelatihanId dan paketPelatihanProgramId wajib diisi." },
        { status: 400 }
      );
    }

    const link = await prisma.paketPelatihanProgram.findFirst({
      where: {
        id: paketPelatihanProgramId,
        paketPelatihanId,
        deletedAt: null,
      },
      include: {
        program: { select: { title: true } },
      },
    });

    if (!link) {
      return NextResponse.json(
        { message: "Program pelatihan tidak ditemukan pada paket ini." },
        { status: 404 }
      );
    }

    const trainingId = link.sisnakerTrainingId?.trim();
    if (!trainingId) {
      return NextResponse.json(
        {
          message:
            "ID Training SISNAKER belum diisi pada program ini. Silakan isi terlebih dahulu di menu Paket Pelatihan > Detail Program.",
        },
        { status: 400 }
      );
    }

    const tokenRow = await prisma.integrationToken.findUnique({
      where: { key: SISNAKER_TOKEN_KEY },
    });

    if (!tokenRow) {
      return NextResponse.json(
        {
          needsToken: true,
          message:
            "Bearer Token SISNAKER belum tersedia. Silakan masukkan token autentikasi terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    let bearerToken = "";
    try {
      bearerToken = decryptSecretToken(tokenRow.encryptedValue);
    } catch {
      return NextResponse.json(
        {
          needsToken: true,
          message:
            "Token SISNAKER tersimpan tidak dapat didekripsi. Silakan masukkan token baru.",
        },
        { status: 401 }
      );
    }

    const kemnakerUrl = `https://api.kemnaker.go.id/pelatihan/v1/trainings/${encodeURIComponent(trainingId)}/trainees`;
    let kemnakerRes: Response;
    try {
      kemnakerRes = await fetch(kemnakerUrl, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
    } catch (fetchError) {
      const errName = fetchError instanceof Error ? fetchError.name : "";
      const errMsg = fetchError instanceof Error ? fetchError.message : "";
      if (errName === "TimeoutError" || errName === "AbortError") {
        return NextResponse.json(
          {
            errorCode: "TIMEOUT",
            message:
              "Koneksi ke server SISNAKER Kemnaker timeout. Periksa koneksi internet atau coba beberapa saat lagi.",
          },
          { status: 504 }
        );
      }
      return NextResponse.json(
        {
          errorCode: "SERVER_UNREACHABLE",
          message: `Server SISNAKER Kemnaker sedang down atau tidak dapat dijangkau${errMsg ? ` (${errMsg})` : ""}.`,
        },
        { status: 503 }
      );
    }

    if (kemnakerRes.status === 401 || kemnakerRes.status === 403) {
      return NextResponse.json(
        {
          needsToken: true,
          errorCode: "TOKEN_EXPIRED",
          message:
            "Token Bearer SISNAKER telah expired, salah, atau tidak memiliki akses. Silakan masukkan token baru.",
        },
        { status: 401 }
      );
    }

    if (kemnakerRes.status === 404) {
      return NextResponse.json(
        {
          errorCode: "NOT_FOUND",
          message:
            "ID Training tidak ditemukan di server SISNAKER Kemnaker (HTTP 404). Periksa kembali ID Training SISNAKER pada program ini.",
        },
        { status: 404 }
      );
    }

    if (kemnakerRes.status === 429) {
      return NextResponse.json(
        {
          errorCode: "RATE_LIMIT",
          message:
            "Terlalu banyak permintaan ke server SISNAKER Kemnaker (HTTP 429). Silakan tunggu sebentar lalu coba lagi.",
        },
        { status: 429 }
      );
    }

    if (kemnakerRes.status >= 500) {
      return NextResponse.json(
        {
          errorCode: "SERVER_DOWN",
          message: `Server SISNAKER Kemnaker sedang mengalami gangguan atau maintenance (HTTP ${kemnakerRes.status}). Silakan coba lagi nanti.`,
        },
        { status: 502 }
      );
    }

    if (!kemnakerRes.ok) {
      return NextResponse.json(
        {
          errorCode: "KEMNAKER_ERROR",
          message: `API Kemnaker mengembalikan status HTTP ${kemnakerRes.status}. Periksa kembali ID Training SISNAKER.`,
        },
        { status: 502 }
      );
    }

    let kemnakerJson: unknown;
    try {
      kemnakerJson = (await kemnakerRes.json()) as unknown;
    } catch {
      return NextResponse.json(
        {
          errorCode: "INVALID_RESPONSE",
          message:
            "Respon dari server SISNAKER Kemnaker tidak valid (bukan JSON). Server kemungkinan sedang bermasalah.",
        },
        { status: 502 }
      );
    }
    const { nikSet, emailSet, totalTrainees } =
      extractNikAndEmailsFromPayload(kemnakerJson);

    // Auto-upsert peserta Live ke lokal jika Form Daftar Ulang terjangkau
    try {
      const liveItems: DaftarUlangSubmissionItem[] = [];
      let page = 1;
      const limit = 200;
      while (true) {
        const liveRes = await fetchDaftarUlangPeserta({
          paketId: paketPelatihanId,
          paketPelatihanProgramId,
          page,
          limit,
        });
        liveItems.push(...liveRes.data);
        if (liveItems.length >= liveRes.total || liveRes.data.length < limit) {
          break;
        }
        page += 1;
      }
      for (const item of liveItems) {
        await upsertPesertaFromSubmission(item);
      }
    } catch {
      // Tetap lanjut mencocokkan data yang sudah ada di DB lokal jika Form Daftar Ulang offline
    }

    const pesertaList = await prisma.pesertaDaftarUlang.findMany({
      where: {
        paketPelatihanId,
        paketPelatihanProgramId,
        deletedAt: null,
      },
      select: {
        id: true,
        nik: true,
        email: true,
      },
    });

    const now = new Date();
    let matchedCount = 0;

    for (const p of pesertaList) {
      const nikVal = p.nik.trim();
      const emailVal = p.email.trim().toLowerCase();
      // Pencocokan menggunakan OR (NIK atau Email)
      const isMatched =
        (Boolean(nikVal) && nikSet.has(nikVal)) ||
        (Boolean(emailVal) && emailSet.has(emailVal));

      if (isMatched) {
        matchedCount += 1;
      }

      await prisma.pesertaDaftarUlang.update({
        where: { id: p.id },
        data: {
          terverifikasiSisnaker: isMatched,
          sisnakerSyncedAt: now,
        },
      });
    }

    await catatLogAktivitas({
      userId: session.user.id,
      userName: session.user.nama,
      aksi: "SINKRON_SISNAKER_PESERTA",
      modul: "PELATIHAN_DAFTAR_ULANG",
      detail: `Sinkron SISNAKER program "${link.program.title}" (ID: ${trainingId}): ${matchedCount} dari ${pesertaList.length} peserta cocok (${totalTrainees} data API Kemnaker).`,
      ipAddress: extractClientIp(req.headers),
    });

    return NextResponse.json({
      success: true,
      totalChecked: pesertaList.length,
      matchedCount,
      totalTraineesFromApi: totalTrainees,
      message: `Sinkron SISNAKER selesai: ${matchedCount} dari ${pesertaList.length} peserta terverifikasi cocok berdasarkan NIK atau Email.`,
    });
  } catch (error) {
    console.error("[POST SINKRON SISNAKER] Error:", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Gagal melakukan sinkronisasi dengan API SISNAKER.",
      },
      { status: 500 }
    );
  }
}
