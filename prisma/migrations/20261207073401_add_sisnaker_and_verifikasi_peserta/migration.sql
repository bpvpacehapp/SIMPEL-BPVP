-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "sisnaker_training_id" TEXT;

-- AlterTable
ALTER TABLE "peserta_daftar_ulang" ADD COLUMN     "berkas_checklist" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "kelengkapan_berkas" TEXT NOT NULL DEFAULT 'TIDAK_LENGKAP',
ADD COLUMN     "sisnaker_synced_at" TIMESTAMP(3),
ADD COLUMN     "status_penerimaan" TEXT NOT NULL DEFAULT 'BELUM_DIPUTUSKAN',
ADD COLUMN     "terverifikasi_sisnaker" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "integration_tokens" (
    "key" TEXT NOT NULL,
    "encrypted_value" TEXT NOT NULL,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_tokens_pkey" PRIMARY KEY ("key")
);
