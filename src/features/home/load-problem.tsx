'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { refresh } from '../api-client';
import { ErrorMessage } from '../goals/controls';

/** Says what could not be loaded, and tries again. `keys` are the lists to ask for. */
export function LoadProblem({ error, keys }: Readonly<{ error: Error; keys: string[] }>) {
  const queryClient = useQueryClient();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <ErrorMessage error={error} />
      <Button variant="outline" size="sm" onClick={() => void refresh(queryClient, keys)}>
        Try again
      </Button>
    </Card>
  );
}
