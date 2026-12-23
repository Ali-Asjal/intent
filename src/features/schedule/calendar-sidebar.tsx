import { SidebarSection } from '@/components/layout/sidebar-section';

const groups = ['Tomorrow', 'This week', 'Later'];

export function CalendarSidebar() {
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
        <p className="text-sm text-muted-foreground">No unscheduled milestones.</p>
      </SidebarSection>
    </>
  );
}
