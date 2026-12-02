-- AlterTable
ALTER TABLE "paket_pelatihan_programs" ADD COLUMN     "custom_online_dates" TEXT[] DEFAULT ARRAY[]::TEXT[];
