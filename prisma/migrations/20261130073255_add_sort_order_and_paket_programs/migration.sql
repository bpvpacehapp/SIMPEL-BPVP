-- AlterTable
ALTER TABLE "proglat_topics" ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "paket_pelatihan_programs" (
    "id" TEXT NOT NULL,
    "paket_pelatihan_id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paket_pelatihan_programs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paket_pelatihan_programs_paket_pelatihan_id_idx" ON "paket_pelatihan_programs"("paket_pelatihan_id");

-- CreateIndex
CREATE INDEX "paket_pelatihan_programs_program_id_idx" ON "paket_pelatihan_programs"("program_id");

-- CreateIndex
CREATE UNIQUE INDEX "paket_pelatihan_programs_paket_pelatihan_id_program_id_key" ON "paket_pelatihan_programs"("paket_pelatihan_id", "program_id");

-- AddForeignKey
ALTER TABLE "paket_pelatihan_programs" ADD CONSTRAINT "paket_pelatihan_programs_paket_pelatihan_id_fkey" FOREIGN KEY ("paket_pelatihan_id") REFERENCES "paket_pelatihan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paket_pelatihan_programs" ADD CONSTRAINT "paket_pelatihan_programs_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "proglat_programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
