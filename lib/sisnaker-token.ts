import { prisma } from "@/lib/prisma";
import { decryptSecretToken, encryptSecretToken } from "@/lib/token-crypto";

export const SISNAKER_TOKEN_KEY = "kemnaker_sisnaker_bearer";

export async function getSisnakerTokenStatus(): Promise<{
  hasToken: boolean;
  updatedAt: string | null;
}> {
  const record = await prisma.integrationToken.findUnique({
    where: { key: SISNAKER_TOKEN_KEY },
    select: { updatedAt: true },
  });
  return {
    hasToken: Boolean(record),
    updatedAt: record?.updatedAt.toISOString() ?? null,
  };
}

export async function saveSisnakerToken(
  rawToken: string,
  userId: string
): Promise<{ updatedAt: string }> {
  const encryptedValue = encryptSecretToken(rawToken);
  const saved = await prisma.integrationToken.upsert({
    where: { key: SISNAKER_TOKEN_KEY },
    create: {
      key: SISNAKER_TOKEN_KEY,
      encryptedValue,
      updatedById: userId,
    },
    update: {
      encryptedValue,
      updatedById: userId,
    },
  });
  return { updatedAt: saved.updatedAt.toISOString() };
}

export async function getDecryptedSisnakerToken(): Promise<
  | { ok: true; token: string }
  | { ok: false; errorCode: "NO_TOKEN" | "DECRYPT_FAILED"; message: string }
> {
  const tokenRow = await prisma.integrationToken.findUnique({
    where: { key: SISNAKER_TOKEN_KEY },
  });

  if (!tokenRow) {
    return {
      ok: false,
      errorCode: "NO_TOKEN",
      message:
        "Bearer Token SISNAKER belum tersedia. Silakan masukkan token autentikasi terlebih dahulu.",
    };
  }

  try {
    const token = decryptSecretToken(tokenRow.encryptedValue);
    return { ok: true, token };
  } catch {
    return {
      ok: false,
      errorCode: "DECRYPT_FAILED",
      message:
        "Token SISNAKER tersimpan tidak dapat didekripsi. Silakan masukkan token baru.",
    };
  }
}
