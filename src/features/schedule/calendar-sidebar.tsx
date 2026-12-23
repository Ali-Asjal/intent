import { SidebarSection } from '@/components/layout/sidebar-section';
import { useGoals } from '@/features/goals/api';

const groups = ['Tomorrow', 'This week', 'Later'];

export function CalendarSidebar() {
  const goals = useGoals();
  const unscheduled = goals.data
    ?.filter((goal) => goal.status === 'ACTIVE')
    .flatMap((goal) =>
      goal.milestones
        .filter((milestone) => milestone.completedAt === null && !milestone.scheduled)
        .map((milestone) => ({ ...milestone, goalTitle: goal.title })),
    );

  return (
    <>
      <SidebarSection title="Horizon">
        {groups.map((group) => (
          <div key={group} className="flex flex-col gap-1">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {group}
            </h3>
            <p className="text-sm text-muted-foreground">Nothing coming up.</p>
          </div>
        ))}
      </SidebarSection>
      <SidebarSection title="Unscheduled milestones">
        {unscheduled?.length === 0 && (
          <p className="text-sm text-muted-foreground">No unscheduled milestones.</p>
        )}
        <ul className="flex flex-col gap-2">
          {unscheduled?.map((milestone) => (
            <li key={milestone.id} className="text-sm wrap-anywhere">
              {milestone.title}
              <span className="block text-xs text-muted-foreground">{milestone.goalTitle}</span>
            </li>
          ))}
        </ul>
      </SidebarSection>
    </>
  );
}
