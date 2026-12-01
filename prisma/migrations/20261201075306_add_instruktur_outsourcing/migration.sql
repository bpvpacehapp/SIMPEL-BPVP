-- CreateTable
CREATE TABLE "instruktur_outsourcing" (
    "id" TEXT NOT NULL,
    "foto_profil" TEXT,
    "nama_lengkap" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "jenis_kelamin" TEXT NOT NULL,
    "tanggal_lahir" TIMESTAMP(3) NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "agama" TEXT NOT NULL,
    "status_perkawinan" TEXT NOT NULL,
    "pendidikan_terakhir" TEXT NOT NULL,
    "no_hp" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "provinsi_id" TEXT NOT NULL,
    "provinsi_nama" TEXT NOT NULL,
    "kabupaten_id" TEXT NOT NULL,
    "kabupaten_nama" TEXT NOT NULL,
    "kecamatan_id" TEXT NOT NULL,
    "kecamatan_nama" TEXT NOT NULL,
    "desa_id" TEXT NOT NULL,
    "desa_nama" TEXT NOT NULL,
    "alamat_detail" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instruktur_outsourcing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instruktur_outsourcing_nama_lengkap_idx" ON "instruktur_outsourcing"("nama_lengkap");

-- CreateIndex
CREATE INDEX "instruktur_outsourcing_nik_idx" ON "instruktur_outsourcing"("nik");

-- CreateIndex
CREATE INDEX "instruktur_outsourcing_deleted_at_idx" ON "instruktur_outsourcing"("deleted_at");
