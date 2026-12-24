'use client';

import { Flag, Plus } from 'lucide-react';
import { useState } from 'react';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { HorizonItem } from '@/contracts/horizon';
import { blockKinds } from '@/domain/schedule/blocks';
import type { LocalDate } from '@/domain/schedule/calendar';
import { useGoals } from '../goals/api';
import { useTimeFormat } from '../settings/use-clock';
import { useHorizon } from './api';
import { goalColorClasses } from '../goals/colors';
import { kindColors, kindLabels } from './block-style';
import { dayFormat } from './format';
import { MiniMonth } from './mini-month';
import { Unscheduled, type KnownBlocks } from './unscheduled';

const groups = [
  ['tomorrow', 'Tomorrow'],
  ['thisWeek', 'This week'],
  ['later', 'Later'],
] as const;

/** Shown under Later until more are asked for. */
const shortList = 3;

const typeLabels: Record<HorizonItem['type'], string> = {
  block: 'Important',
  milestone: 'Milestone due',
  goal: 'Goal target',
};

export const kindKey = (kind: string) => `kind:${kind}`;
export const goalKey = (goalId: string) => `goal:${goalId}`;

type CalendarSidebarProps = {
  today: LocalDate | null;
  selected: LocalDate | null;
  onSelectDate: (date: LocalDate) => void;
  onNew: () => void;
  /** `null` until they are loaded. */
  known: KnownBlocks | null;
  /** The keys of what has been switched off. */
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
};

export function CalendarSidebar({
  today,
  selected,
  onSelectDate,
  onNew,
  known,
  hidden,
  onToggle,
}: Readonly<CalendarSidebarProps>) {
  const goals = useGoals();
  const active = goals.data?.filter((goal) => goal.status === 'ACTIVE') ?? [];

  return (
    <>
      <Button data-dismiss disabled={!selected} onClick={onNew}>
        <Plus aria-hidden />
        New block
      </Button>
      {today && selected && (
        <MiniMonth
          key={selected.slice(0, 7)}
          today={today}
          selected={selected}
          onSelect={onSelectDate}
        />
      )}
      <Unscheduled today={today} known={known} />
      <SidebarSection title="My calendars" collapsible>
        <ul className="flex flex-col">
          {blockKinds.map((kind) => (
            <CalendarToggle
              key={kind}
              label={kind === 'DEEP_WORK' ? kindLabels[kind] : `${kindLabels[kind]}s`}
              fill={goalColorClasses[kindColors[kind]]}
              checked={!hidden.has(kindKey(kind))}
              onChange={() => {
                onToggle(kindKey(kind));
              }}
            />
          ))}
        </ul>
      </SidebarSection>
      {active.length > 0 && (
        <SidebarSection title="Goals" collapsible>
          <ul className="flex flex-col">
            {active.map((goal) => (
              <CalendarToggle
                key={goal.id}
                label={goal.title}
                fill={goalColorClasses[goal.color]}
                checked={!hidden.has(goalKey(goal.id))}
                onChange={() => {
                  onToggle(goalKey(goal.id));
                }}
              />
            ))}
          </ul>
        </SidebarSection>
      )}
      <Horizon today={today} onSelectDate={onSelectDate} />
    </>
  );
}

type CalendarToggleProps = {
  label: string;
  fill: string;
  checked: boolean;
  onChange: () => void;
};

function CalendarToggle({ label, fill, checked, onChange }: CalendarToggleProps) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm transition-colors hover:bg-muted">
        <span className="relative flex size-4 shrink-0">
          <input
            type="checkbox"
            className={cn(
              'peer size-4 cursor-pointer appearance-none rounded border-2 border-input',
              checked && `${fill} border-transparent`,
            )}
            checked={checked}
            onChange={onChange}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden items-center justify-center text-xs leading-none font-bold text-neutral-950 peer-checked:flex"
          >
            ✓
          </span>
        </span>
        <span className="min-w-0 truncate">{label}</span>
      </label>
    </li>
  );
}

function Horizon({
  today,
  onSelectDate,
}: Readonly<{ today: LocalDate | null; onSelectDate: (date: LocalDate) => void }>) {
  const horizon = useHorizon(today);
  const { formatTime } = useTimeFormat();
  const [all, setAll] = useState(false);
  const data = horizon.data;
  const empty = data && groups.every(([group]) => data[group].length === 0);

  return (
    <SidebarSection title="Horizon" collapsible>
      {horizon.error && (
        <p role="alert" className="text-sm">
          {horizon.error.message}
        </p>
      )}
      {empty && <p className="text-sm text-muted-foreground">Nothing coming up.</p>}
      {/* Only the groups with something in them, to keep the sidebar short. */}
      {groups.map(([group, label]) => {
        const items = data?.[group] ?? [];
        if (items.length === 0) return null;
        const shown = group === 'later' && !all ? items.slice(0, shortList) : items;
        return (
          <div key={group} className="flex flex-col">
            <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
            <ul aria-label={label} className="flex flex-col">
              {shown.map((item) => (
                <li key={`${item.type}:${item.id}`}>
                  <button
                    type="button"
                    data-dismiss
                    title={`${typeLabels[item.type]}: ${item.title}`}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-left text-sm transition-colors pointer-coarse:min-h-11 hover:bg-muted"
                    onClick={() => {
                      onSelectDate(item.date);
                    }}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        item.color ? goalColorClasses[item.color] : 'bg-primary',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {item.type === 'goal' && <Flag aria-hidden className="mr-1 inline size-3" />}
                      {item.title}
                    </span>{' '}
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {group === 'tomorrow' && item.startMinute !== null
                        ? formatTime(item.startMinute)
                        : dayFormat.format(item.date).replace(/^\w+,? /, '')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {shown.length < items.length && (
              <Button
                variant="ghost"
                size="sm"
                className="self-start text-muted-foreground"
                onClick={() => {
                  setAll(true);
                }}
              >
                Show {items.length - shown.length} more
              </Button>
            )}
          </div>
        );
      })}
    </SidebarSection>
  );
}
