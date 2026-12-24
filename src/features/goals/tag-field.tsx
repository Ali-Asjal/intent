'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/components/ui/cn';
import { cleanTag, knownTags, tagLength } from '@/domain/goals/tag';
import { useSessions } from '../sessions/api';
import { useGoals } from './api';

/** The suggested tags and every one in use, the oldest first. */
function useKnownTags() {
  const goals = useGoals();
  const sessions = useSessions(undefined);
  return knownTags([
    ...(sessions.data?.sessions ?? []).map((session) => session.tag).reverse(),
    ...(goals.data ?? []).map((goal) => goal.tag),
  ]);
}

type TagFieldProps = { value: string | null; onChange: (tag: string | null) => void };

/** Picks what kind of work something is, or names a new kind. Pressing a tag again takes it off. */
export function TagField({ value, onChange }: Readonly<TagFieldProps>) {
  const id = useId();
  const known = useKnownTags();
  const [typed, setTyped] = useState('');

  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Tag (optional)</legend>
      <div className="flex flex-wrap gap-1.5">
        {known.map((tag) => (
          <Button
            key={tag}
            variant="outline"
            size="sm"
            aria-pressed={value === tag}
            className={cn(
              'h-7 rounded-full px-3 text-xs',
              value === tag &&
                'border-transparent bg-foreground text-background hover:border-transparent hover:bg-foreground',
            )}
            onClick={() => {
              setTyped('');
              onChange(value === tag ? null : tag);
            }}
          >
            {tag}
          </Button>
        ))}
        <label htmlFor={id} className="sr-only">
          Your own tag
        </label>
        <Input
          id={id}
          maxLength={tagLength}
          placeholder="Your own…"
          className="h-7 w-32 rounded-full text-xs pointer-coarse:h-10"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            onChange(cleanTag(event.target.value, known));
          }}
        />
      </div>
    </fieldset>
  );
}
