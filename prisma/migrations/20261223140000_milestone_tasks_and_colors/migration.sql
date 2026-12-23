-- AlterTable
ALTER TABLE "BlockSeries" ADD COLUMN     "color" TEXT;

-- AlterTable
ALTER TABLE "TimeBlock" DROP COLUMN "completedAt",
ADD COLUMN     "color" TEXT;

