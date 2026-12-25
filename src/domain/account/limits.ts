/**
 * The most one account can keep. Far above what a person makes by hand, so that only a script or a
 * fault meets them, and low enough that one account can't fill the database.
 */
export const mostPerAccount = {
  goals: 200,
  milestones: 2000,
  blocks: 20_000,
  repeats: 500,
  sessions: 20_000,
  timelapses: 5000,
} as const;

/** A list can be put in a new order only up to this long. */
export const mostMilestonesPerGoal = 500;

/** Each pause and resume adds a stretch. A day of pomodoros makes fewer than 100. */
export const mostStretchesPerSession = 500;

/** Changes one account can ask for in a minute. */
export const changesPerMinute = 120;
