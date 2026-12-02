-- CreateEnum
CREATE TYPE "InstrukturSource" AS ENUM ('SIMPEG', 'OUTSOURCING');

-- CreateEnum
CREATE TYPE "InstrukturPeran" AS ENUM ('UTAMA', 'PENGGANTI');

-- CreateTable
CREATE TABLE "paket_pelatihan_program_instrukturs" (
    "id" TEXT NOT NULL,
    "paket_pelatihan_program_id" TEXT NOT NULL,
    "source" "InstrukturSource" NOT NULL,
    "peran" "InstrukturPeran" NOT NULL DEFAULT 'PENGGANTI',
    "user_id" TEXT,
    "outsourcing_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "paket_pelatihan_program_instrukturs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paket_pelatihan_program_instrukturs_paket_pelatihan_program_idx" ON "paket_pelatihan_program_instrukturs"("paket_pelatihan_program_id");

-- CreateIndex
CREATE INDEX "paket_pelatihan_program_instrukturs_user_id_idx" ON "paket_pelatihan_program_instrukturs"("user_id");

-- CreateIndex
CREATE INDEX "paket_pelatihan_program_instrukturs_outsourcing_id_idx" ON "paket_pelatihan_program_instrukturs"("outsourcing_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_paket_prog_inst_user" ON "paket_pelatihan_program_instrukturs"("paket_pelatihan_program_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_paket_prog_inst_out" ON "paket_pelatihan_program_instrukturs"("paket_pelatihan_program_id", "outsourcing_id");

-- AddForeignKey
ALTER TABLE "paket_pelatihan_program_instrukturs" ADD CONSTRAINT "paket_pelatihan_program_instrukturs_paket_pelatihan_progra_fkey" FOREIGN KEY ("paket_pelatihan_program_id") REFERENCES "paket_pelatihan_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paket_pelatihan_program_instrukturs" ADD CONSTRAINT "paket_pelatihan_program_instrukturs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paket_pelatihan_program_instrukturs" ADD CONSTRAINT "paket_pelatihan_program_instrukturs_outsourcing_id_fkey" FOREIGN KEY ("outsourcing_id") REFERENCES "instruktur_outsourcing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
