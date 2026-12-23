-- A task is its milestone. Deleting a milestone used to leave its tasks on the calendar.
DELETE FROM "TimeBlock" WHERE "kind" = 'TASK' AND "milestoneId" IS NULL AND "seriesId" IS NULL;
UPDATE "TimeBlock" SET "isSkipped" = true WHERE "kind" = 'TASK' AND "milestoneId" IS NULL;
DELETE FROM "BlockSeries" WHERE "kind" = 'TASK' AND "milestoneId" IS NULL;
