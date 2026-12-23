-- CreateEnum
CREATE TYPE "BlockKind" AS ENUM ('DEEP_WORK', 'EVENT');

-- CreateTable
CREATE TABLE "TimeBlock" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "kind" "BlockKind" NOT NULL DEFAULT 'DEEP_WORK',
    "localDate" DATE NOT NULL,
    "startMinute" INTEGER,
    "durationMin" INTEGER,
    "goalId" TEXT,
    "milestoneId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlockSeries" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "kind" "BlockKind" NOT NULL DEFAULT 'DEEP_WORK',
    "weekdays" INTEGER[],
    "startMinute" INTEGER,
    "durationMin" INTEGER,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "goalId" TEXT,
    "milestoneId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockSeries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimeBlock_userId_localDate_idx" ON "TimeBlock"("userId", "localDate");

-- CreateIndex
CREATE INDEX "TimeBlock_milestoneId_idx" ON "TimeBlock"("milestoneId");

-- CreateIndex
CREATE INDEX "BlockSeries_userId_startsOn_idx" ON "BlockSeries"("userId", "startsOn");

-- CreateIndex
CREATE INDEX "BlockSeries_milestoneId_idx" ON "BlockSeries"("milestoneId");

-- AddForeignKey
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeBlock" ADD CONSTRAINT "TimeBlock_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockSeries" ADD CONSTRAINT "BlockSeries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockSeries" ADD CONSTRAINT "BlockSeries_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockSeries" ADD CONSTRAINT "BlockSeries_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;
