-- DropIndex
DROP INDEX "peserta_daftar_ulang_nik_paket_pelatihan_id_key";

-- DropIndex
DROP INDEX "peserta_daftar_ulang_nomor_bukti_key";

-- AlterTable
ALTER TABLE "peserta_daftar_ulang" DROP COLUMN "nomor_bukti";

-- CreateIndex
CREATE INDEX "peserta_daftar_ulang_nik_paket_pelatihan_id_idx" ON "peserta_daftar_ulang"("nik", "paket_pelatihan_id");
