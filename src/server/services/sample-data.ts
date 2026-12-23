import { db } from '../db/client';

const day = 24 * 60 * 60 * 1000;

/** Gives a new guest something to explore. Dates are relative, so they never look stale. */
export async function addSampleData(userId: string, now = new Date()) {
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const inDays = (days: number) => new Date(today + days * day);

  const goals = [
    {
      title: 'Ship a portfolio project',
      why: 'Show what I can build from start to finish.',
      color: 'indigo',
      targetDate: inDays(60),
      milestones: [
        { title: 'Sketch the main screens', completedAt: now },
        { title: 'Build the first working version', dueDate: inDays(14) },
        { title: 'Put it online', dueDate: inDays(45) },
      ],
    },
    {
      title: 'Run a 10K',
      why: 'More energy during the week.',
      color: 'teal',
      targetDate: inDays(90),
      milestones: [{ title: 'Run 5 km without stopping', dueDate: inDays(30) }],
    },
  ];

  for (const [position, { milestones, ...goal }] of goals.entries()) {
    await db().goal.create({
      data: {
        ...goal,
        userId,
        position,
        milestones: {
          // The composite relation fills in `goalId` and `userId` from the goal.
          create: milestones.map((milestone, index) => ({ ...milestone, position: index })),
        },
      },
    });
  }
}
