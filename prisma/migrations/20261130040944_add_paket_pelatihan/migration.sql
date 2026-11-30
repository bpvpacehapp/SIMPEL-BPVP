-- CreateTable
CREATE TABLE "paket_pelatihan" (
    "id" TEXT NOT NULL,
    "jenis_pelatihan_id" TEXT NOT NULL,
    "tahun" INTEGER NOT NULL DEFAULT 2026,
    "batch" INTEGER NOT NULL DEFAULT 1,
    "tgl_mulai_pendaftaran" TIMESTAMP(3) NOT NULL,
    "tgl_akhir_pendaftaran" TIMESTAMP(3) NOT NULL,
    "jenis_tes" TEXT NOT NULL DEFAULT 'SEKALIGUS',
    "tes_sekaligus" BOOLEAN NOT NULL DEFAULT false,
    "tgl_mulai_tes_tulis" TIMESTAMP(3),
    "tgl_akhir_tes_tulis" TIMESTAMP(3),
    "tgl_mulai_tes_wawancara" TIMESTAMP(3),
    "tgl_akhir_tes_wawancara" TIMESTAMP(3),
    "tgl_pengumuman" TIMESTAMP(3) NOT NULL,
    "tgl_mulai_daftar_ulang" TIMESTAMP(3) NOT NULL,
    "tgl_akhir_daftar_ulang" TIMESTAMP(3) NOT NULL,
    "tgl_mulai_pelatihan" TIMESTAMP(3) NOT NULL,
    "jam_pelatihan_per_hari" INTEGER NOT NULL DEFAULT 8,
    "sabtu_masuk" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paket_pelatihan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paket_pelatihan_jenis_pelatihan_id_idx" ON "paket_pelatihan"("jenis_pelatihan_id");

-- CreateIndex
CREATE INDEX "paket_pelatihan_tahun_idx" ON "paket_pelatihan"("tahun");

-- CreateIndex
CREATE INDEX "paket_pelatihan_batch_idx" ON "paket_pelatihan"("batch");

-- CreateIndex
CREATE INDEX "paket_pelatihan_deleted_at_idx" ON "paket_pelatihan"("deleted_at");

-- AddForeignKey
ALTER TABLE "paket_pelatihan" ADD CONSTRAINT "paket_pelatihan_jenis_pelatihan_id_fkey" FOREIGN KEY ("jenis_pelatihan_id") REFERENCES "jenis_pelatihan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
