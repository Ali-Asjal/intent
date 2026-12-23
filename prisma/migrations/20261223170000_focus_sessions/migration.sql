-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'RECOVERED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "CaptureMode" AS ENUM ('NONE', 'FRAMES', 'RECORDER');

-- CreateTable
CREATE TABLE "FocusSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "plannedMinutes" INTEGER,
    "captureMode" "CaptureMode" NOT NULL DEFAULT 'NONE',
    "reflection" TEXT,
    "timeBlockId" TEXT,
    "goalId" TEXT,
    "milestoneId" TEXT,

    CONSTRAINT "FocusSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionSegment" (
    "id" TEXT NOT NULL,
    "focusSessionId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "SessionSegment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FocusSession_userId_startedAt_idx" ON "FocusSession"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "FocusSession_timeBlockId_idx" ON "FocusSession"("timeBlockId");

-- CreateIndex
CREATE INDEX "FocusSession_goalId_idx" ON "FocusSession"("goalId");

-- CreateIndex
CREATE INDEX "FocusSession_milestoneId_idx" ON "FocusSession"("milestoneId");

-- CreateIndex
CREATE INDEX "SessionSegment_focusSessionId_idx" ON "SessionSegment"("focusSessionId");

-- AddForeignKey
ALTER TABLE "FocusSession" ADD CONSTRAINT "FocusSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FocusSession" ADD CONSTRAINT "FocusSession_timeBlockId_fkey" FOREIGN KEY ("timeBlockId") REFERENCES "TimeBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FocusSession" ADD CONSTRAINT "FocusSession_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FocusSession" ADD CONSTRAINT "FocusSession_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionSegment" ADD CONSTRAINT "SessionSegment_focusSessionId_fkey" FOREIGN KEY ("focusSessionId") REFERENCES "FocusSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A user has at most one running or paused session, and a session one open segment. These stop
-- two tabs from starting or resuming at once.
CREATE UNIQUE INDEX "FocusSession_one_live_per_user" ON "FocusSession"("userId") WHERE "status" IN ('ACTIVE', 'PAUSED');
CREATE UNIQUE INDEX "SessionSegment_one_open_per_session" ON "SessionSegment"("focusSessionId") WHERE "endedAt" IS NULL;
