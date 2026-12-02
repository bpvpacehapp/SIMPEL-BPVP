-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "lokasi_pelatihan_id" TEXT;

-- CreateTable
CREATE TABLE "lokasi_pelatihan" (
    "id" TEXT NOT NULL,
    "nama_lokasi" TEXT NOT NULL,
    "provinsi_id" TEXT NOT NULL,
    "provinsi_nama" TEXT NOT NULL,
    "kabupaten_id" TEXT NOT NULL,
    "kabupaten_nama" TEXT NOT NULL,
    "alamat_lengkap" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lokasi_pelatihan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lokasi_pelatihan_nama_lokasi_idx" ON "lokasi_pelatihan"("nama_lokasi");

-- CreateIndex
CREATE INDEX "lokasi_pelatihan_deleted_at_idx" ON "lokasi_pelatihan"("deleted_at");

-- CreateIndex
CREATE INDEX "paket_pelatihan_programs_lokasi_pelatihan_id_idx" ON "paket_pelatihan_programs"("lokasi_pelatihan_id");

-- AddForeignKey
ALTER TABLE "paket_pelatihan_programs" ADD CONSTRAINT "paket_pelatihan_programs_lokasi_pelatihan_id_fkey" FOREIGN KEY ("lokasi_pelatihan_id") REFERENCES "lokasi_pelatihan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
