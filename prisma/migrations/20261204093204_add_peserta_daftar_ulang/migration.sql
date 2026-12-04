-- CreateTable
CREATE TABLE "peserta_daftar_ulang" (
    "id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "nomor_bukti" TEXT NOT NULL,
    "paket_pelatihan_id" TEXT NOT NULL,
    "paket_pelatihan_program_id" TEXT NOT NULL,
    "nik" VARCHAR(16) NOT NULL,
    "nama" TEXT NOT NULL,
    "tempat_lahir" TEXT NOT NULL,
    "tanggal_lahir" DATE NOT NULL,
    "jenis_kelamin" TEXT NOT NULL,
    "alamat_ktp" TEXT NOT NULL,
    "pendidikan_terakhir" TEXT NOT NULL,
    "provinsi_kode" TEXT NOT NULL,
    "provinsi_nama" TEXT NOT NULL,
    "kabupaten_kode" TEXT NOT NULL,
    "kabupaten_nama" TEXT NOT NULL,
    "kecamatan_kode" TEXT NOT NULL,
    "kecamatan_nama" TEXT NOT NULL,
    "kelurahan_kode" TEXT NOT NULL,
    "kelurahan_nama" TEXT NOT NULL,
    "no_whatsapp" TEXT NOT NULL,
    "no_darurat" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "waktu_persetujuan" TIMESTAMP(3) NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL,
    "files_json" JSONB NOT NULL DEFAULT '[]',
    "deleted_at" TIMESTAMP(3),
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "peserta_daftar_ulang_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "peserta_daftar_ulang_external_id_key" ON "peserta_daftar_ulang"("external_id");

-- CreateIndex
CREATE UNIQUE INDEX "peserta_daftar_ulang_nomor_bukti_key" ON "peserta_daftar_ulang"("nomor_bukti");

-- CreateIndex
CREATE INDEX "peserta_daftar_ulang_paket_pelatihan_id_idx" ON "peserta_daftar_ulang"("paket_pelatihan_id");

-- CreateIndex
CREATE INDEX "peserta_daftar_ulang_paket_pelatihan_program_id_idx" ON "peserta_daftar_ulang"("paket_pelatihan_program_id");

-- CreateIndex
CREATE INDEX "peserta_daftar_ulang_nik_idx" ON "peserta_daftar_ulang"("nik");

-- CreateIndex
CREATE INDEX "peserta_daftar_ulang_deleted_at_idx" ON "peserta_daftar_ulang"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "peserta_daftar_ulang_nik_paket_pelatihan_id_key" ON "peserta_daftar_ulang"("nik", "paket_pelatihan_id");

-- AddForeignKey
ALTER TABLE "peserta_daftar_ulang" ADD CONSTRAINT "peserta_daftar_ulang_paket_pelatihan_id_fkey" FOREIGN KEY ("paket_pelatihan_id") REFERENCES "paket_pelatihan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "peserta_daftar_ulang" ADD CONSTRAINT "peserta_daftar_ulang_paket_pelatihan_program_id_fkey" FOREIGN KEY ("paket_pelatihan_program_id") REFERENCES "paket_pelatihan_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
