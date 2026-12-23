'use client';

import { Download } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useAccount } from '@/components/layout/account';
import { AppShell } from '@/components/layout/app-shell';
import { useStoredChoice } from '@/components/layout/browser-state';
import { Canvas } from '@/components/layout/canvas';
import { themes, type Theme } from '@/components/layout/theme';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSessions } from '../sessions/api';
import { downloadSessions } from '../sessions/export';
import { views } from '../schedule/view-picker';
import { lengthLabels, sessionLengths, useSessionLength, useShowSessions } from './preferences';
import { useTheme } from './use-theme';

const themeLabels: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };

const sections = ['Appearance', 'Calendar', 'Sessions', 'Data', 'Account'] as const;

export function SettingsScreen() {
  const [theme, setTheme] = useTheme();
  const [view, setView] = useStoredChoice(
    'intent:view',
    views.map((one) => one.value),
    'day',
  );
  const [showSessions, setShowSessions] = useShowSessions();
  const [length, setLength] = useSessionLength();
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
              <a href={`#${section.toLowerCase()}`}>{section}</a>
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
                  className="size-5 accent-primary"
                  checked={showSessions}
                  onChange={(event) => {
                    setShowSessions(event.target.checked);
                  }}
                />
              )}
            </Row>
            <Later label="First day of the week" />
            <Later label="12 or 24 hour clock" />
            <Later label="Google Calendar sync" />
          </Section>

          <Section title="Sessions">
            <Choice
              label="Default session length"
              value={length}
              options={sessionLengths.map((value) => [value, lengthLabels[value]] as const)}
              onChange={setLength}
            />
            <Later label="Pomodoro focus and break rounds" />
            <Later label="Sound and notification when time is up" />
            <Later label="Camera and timelapse" />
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
            <Later label="Import data" />
            <Later label="Delete account and all data" />
          </Section>

          <Section title="Account">
            <Row label={isGuest ? 'Signed in as a guest' : `Signed in as ${name}`}>
              {(id) => (
                <Button id={id} variant="outline" size="sm" onClick={signOut}>
                  Sign out
                </Button>
              )}
            </Row>
          </Section>
        </div>
      </Canvas>
    </AppShell>
  );
}

function Section({
  title,
  children,
}: Readonly<{ title: (typeof sections)[number]; children: ReactNode }>) {
  return (
    <section aria-labelledby={title.toLowerCase()}>
      <Card className="flex flex-col divide-y py-2">
        <h2 id={title.toLowerCase()} className="scroll-mt-4 py-2 text-lg font-semibold">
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
          className="h-9 min-w-40 rounded-md border border-input bg-card px-2 text-sm pointer-coarse:h-11 pointer-coarse:text-base"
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

/** A setting that is planned but not built. */
function Later({ label }: Readonly<{ label: string }>) {
  return (
    <Row label={label}>
      {(id) => (
        <Button id={id} variant="outline" size="sm" disabled>
          Coming soon
        </Button>
      )}
    </Row>
  );
}
