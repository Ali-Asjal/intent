'use client';

import { ChevronRight, Download } from 'lucide-react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { useAccount } from '@/components/layout/account';
import { AppShell } from '@/components/layout/app-shell';
import { useStoredChoice } from '@/components/layout/browser-state';
import { Canvas } from '@/components/layout/canvas';
import { themes, type Theme } from '@/components/layout/theme';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { selectClasses } from '@/components/ui/field';
import { clocks, type Clock } from '@/domain/schedule/blocks';
import { timerModes } from '@/domain/sessions/timer';
import { send } from '../api-client';
import type { Problem } from '../auth/problems';
import { ErrorMessage } from '../goals/controls';
import { useSessions } from '../sessions/api';
import { downloadSessions } from '../sessions/export';
import { LengthPicker } from '../sessions/length-picker';
import { ConnectedAccounts } from './connected-accounts';
import { views } from '../schedule/view-picker';
import { timerLabels } from '../sessions/timer-picker';
import { useSessionLength, useShowSessions, useTimerMode, useTimerSound } from './preferences';
import { useClock } from './use-clock';
import { useTheme } from './use-theme';

const themeLabels: Record<Theme, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  grey: 'Grey',
};

const clockLabels: Record<Clock, string> = { '24': '24-hour (14:30)', '12': 'AM/PM (2:30 PM)' };

const sections = [
  'Appearance',
  'Calendar',
  'Sessions',
  'Data',
  'Connected accounts',
  'Account',
] as const;

const anchor = (section: (typeof sections)[number]) => section.toLowerCase().replace(' ', '-');

export function SettingsScreen({ returned }: Readonly<{ returned: Problem | null }>) {
  const [theme, setTheme] = useTheme();
  const [clock, setClock] = useClock();
  const [view, setView] = useStoredChoice(
    'intent:view',
    views.map((one) => one.value),
    'day',
  );
  const [showSessions, setShowSessions] = useShowSessions();
  const [length, setLength] = useSessionLength();
  const [timer, setTimer] = useTimerMode();
  const [sound, setSound] = useTimerSound();
  const sessions = useSessions(undefined);
  const { name, isGuest, signOut } = useAccount();

  return (
    <AppShell
      workspace="settings"
      toolbar={<h1 className="text-base font-semibold">Settings</h1>}
      sidebar={
        <nav aria-label="Settings sections" className="flex flex-col">
          {sections.map((section) => (
            <Button key={section} asChild variant="ghost" size="sm" className="justify-start">
              <a href={`#${anchor(section)}`} data-dismiss>
                {section}
              </a>
            </Button>
          ))}
        </nav>
      }
    >
      <Canvas className="gap-3 px-3 pt-3">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <Section title="Appearance">
            <Choice
              label="Theme"
              value={theme}
              options={themes.map((value) => [value, themeLabels[value]] as const)}
              onChange={setTheme}
            />
            <Choice
              label="Clock"
              value={clock}
              options={clocks.map((value) => [value, clockLabels[value]] as const)}
              onChange={setClock}
            />
          </Section>

          <Section title="Calendar">
            <Choice
              label="Calendar view"
              value={view}
              options={views.map((one) => [one.value, one.label] as const)}
              onChange={setView}
            />
            <Row label="Show sessions on the calendar">
              {(id) => (
                <input
                  id={id}
                  type="checkbox"
                  className="size-5"
                  checked={showSessions}
                  onChange={(event) => {
                    setShowSessions(event.target.checked);
                  }}
                />
              )}
            </Row>
          </Section>

          <Section title="Sessions">
            <Choice
              label="Timer"
              value={timer}
              options={timerModes.map((mode) => [mode, timerLabels[mode]] as const)}
              onChange={setTimer}
            />
            <Row label="Sound when a round, break or countdown ends">
              {(id) => (
                <input
                  id={id}
                  type="checkbox"
                  className="size-5"
                  checked={sound}
                  onChange={(event) => {
                    setSound(event.target.checked);
                  }}
                />
              )}
            </Row>
            <div className="py-3">
              <LengthPicker value={length} onChange={setLength} label="Default session length" />
            </div>
            <Row label="Past sessions, to look back on, change or delete">
              {(id) => (
                <Button asChild variant="outline" size="sm">
                  <Link id={id} href="/settings/history" aria-label="Open history">
                    History
                    <ChevronRight aria-hidden />
                  </Link>
                </Button>
              )}
            </Row>
          </Section>

          <Section title="Data">
            <Row label="Session history (CSV file)">
              {(id) => (
                <Button
                  id={id}
                  variant="outline"
                  size="sm"
                  disabled={!sessions.data?.sessions.length}
                  onClick={() => {
                    if (sessions.data) {
                      downloadSessions(sessions.data.sessions, Date.now() + sessions.data.offset);
                    }
                  }}
                >
                  <Download aria-hidden />
                  Export
                </Button>
              )}
            </Row>
            <Row label="Everything (JSON file)">
              {(id) => (
                <Button asChild variant="outline" size="sm">
                  <a id={id} href="/api/v1/account" download aria-label="Export everything">
                    <Download aria-hidden />
                    Export
                  </a>
                </Button>
              )}
            </Row>
          </Section>

          <Section title="Connected accounts">
            <ConnectedAccounts returned={returned} />
          </Section>

          <Section title="Account">
            <Row label={isGuest ? 'Signed in as a guest' : `Signed in as ${name}`}>
              {(id) => (
                <Button id={id} variant="outline" size="sm" onClick={signOut}>
                  Sign out
                </Button>
              )}
            </Row>
            <DeleteAccount />
          </Section>
        </div>
      </Canvas>
    </AppShell>
  );
}

/** Asks first, because nothing can bring an account back. */
function DeleteAccount() {
  const [asking, setAsking] = useState(false);
  const { leave } = useAccount();
  const removal = useMutation({
    mutationFn: () => send('/account', 'DELETE'),
    onSuccess: leave,
  });

  return (
    <>
      <Row label="Delete account and all data">
        {(id) => (
          <Button
            id={id}
            variant="outline"
            size="sm"
            onClick={() => {
              setAsking(true);
            }}
          >
            Delete account
          </Button>
        )}
      </Row>
      <Dialog open={asking} onOpenChange={setAsking} title="Delete your account?">
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            This deletes your goals, calendar and sessions for good. Nobody can bring them back.
          </p>
          <ErrorMessage error={removal.error} />
          <div className="flex justify-end gap-2">
            <Button
              autoFocus
              variant="outline"
              onClick={() => {
                setAsking(false);
              }}
            >
              Keep my account
            </Button>
            <Button
              variant="danger"
              disabled={removal.isPending || removal.isSuccess}
              onClick={() => {
                removal.mutate();
              }}
            >
              Delete everything
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function Section({
  title,
  children,
}: Readonly<{ title: (typeof sections)[number]; children: ReactNode }>) {
  return (
    <section aria-labelledby={anchor(title)}>
      <Card className="flex flex-col divide-y py-2">
        <h2 id={anchor(title)} className="scroll-mt-4 py-2 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </Card>
    </section>
  );
}

function Row({
  label,
  children,
}: Readonly<{ label: string; children: (id: string) => ReactNode }>) {
  const id = useId();
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2">
      <label htmlFor={id} className="text-sm wrap-anywhere">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function Choice<Value extends string>({
  label,
  value,
  options,
  onChange,
}: Readonly<{
  label: string;
  value: Value;
  options: readonly (readonly [Value, string])[];
  onChange: (value: Value) => void;
}>) {
  return (
    <Row label={label}>
      {(id) => (
        <select
          id={id}
          className={`min-w-40 ${selectClasses}`}
          value={value}
          onChange={(event) => {
            const chosen = options.find(([option]) => option === event.target.value);
            if (chosen) onChange(chosen[0]);
          }}
        >
          {options.map(([option, text]) => (
            <option key={option} value={option}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Row>
  );
}
