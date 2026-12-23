-- AlterEnum
ALTER TYPE "BlockKind" ADD VALUE 'TASK';

-- AlterTable
ALTER TABLE "TimeBlock" ADD COLUMN     "completedAt" TIMESTAMP(3);

