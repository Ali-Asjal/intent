-- AlterTable
ALTER TABLE "TimeBlock" ADD COLUMN     "isImportant" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isSkipped" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "occurrenceDate" DATE,
ADD COLUMN     "seriesId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BlockSeries_id_userId_key" ON "BlockSeries"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "TimeBlock_seriesId_occurrenceDate_key" ON "TimeBlock"("seriesId", "occurrenceDate");

-- AddForeignKey
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_seriesId_userId_fkey" FOREIGN KEY ("seriesId", "userId") REFERENCES "BlockSeries"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

