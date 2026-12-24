-- How a session shows its time. The lengths are only for a pomodoro.
CREATE TYPE "TimerMode" AS ENUM ('STOPWATCH', 'COUNTDOWN', 'POMODORO');

ALTER TABLE "FocusSession"
  ADD COLUMN "timerMode" "TimerMode" NOT NULL DEFAULT 'STOPWATCH',
  ADD COLUMN "focusMinutes" INTEGER,
  ADD COLUMN "breakMinutes" INTEGER,
  ADD COLUMN "longBreakMinutes" INTEGER,
  ADD COLUMN "longBreakEvery" INTEGER;
