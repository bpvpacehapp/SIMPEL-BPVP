-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "custom_offline_dates" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "sabtu_masuk" BOOLEAN;
