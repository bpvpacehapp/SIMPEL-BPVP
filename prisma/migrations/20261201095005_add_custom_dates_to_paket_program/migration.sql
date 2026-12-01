-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "custom_libur_dates" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "custom_masuk_dates" TEXT[] DEFAULT ARRAY[]::TEXT[];
