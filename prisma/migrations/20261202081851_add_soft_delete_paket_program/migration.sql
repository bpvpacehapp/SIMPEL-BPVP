-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "paket_pelatihan_programs_deleted_at_idx" ON "paket_pelatihan_programs"("deleted_at");
