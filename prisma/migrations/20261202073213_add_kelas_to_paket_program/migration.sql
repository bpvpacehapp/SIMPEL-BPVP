-- DropIndex
DROP INDEX "paket_pelatihan_programs_paket_pelatihan_id_program_id_key";

-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "kelas" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "paket_pelatihan_programs_paket_pelatihan_id_program_id_idx" ON "paket_pelatihan_programs"("paket_pelatihan_id", "program_id");
