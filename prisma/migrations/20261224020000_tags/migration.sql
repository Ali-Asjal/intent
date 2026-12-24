-- What kind of work a goal, or a session without a goal, is.
ALTER TABLE "Goal" ADD COLUMN "tag" TEXT;
ALTER TABLE "FocusSession" ADD COLUMN "tag" TEXT;
