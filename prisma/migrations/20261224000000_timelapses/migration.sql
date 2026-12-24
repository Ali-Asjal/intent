-- CreateTable
CREATE TABLE "Timelapse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "focusSessionId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "aspectRatio" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "fps" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "renderer" TEXT NOT NULL,
    "overlay" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Timelapse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Timelapse_userId_createdAt_idx" ON "Timelapse"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Timelapse_focusSessionId_idx" ON "Timelapse"("focusSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "FocusSession_id_userId_key" ON "FocusSession"("id", "userId");

-- AddForeignKey
ALTER TABLE "Timelapse" ADD CONSTRAINT "Timelapse_focusSessionId_userId_fkey" FOREIGN KEY ("focusSessionId", "userId") REFERENCES "FocusSession"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

