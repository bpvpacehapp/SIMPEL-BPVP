-- AlterTable
ALTER TABLE "paket_pelatihan" ADD COLUMN     "assesment_wajib" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "membutuhkan_assesment" BOOLEAN NOT NULL DEFAULT false;
