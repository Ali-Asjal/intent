import { occurrenceDateSchema, updateBlockSchema } from '@/contracts/blocks';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { skipOccurrence, updateOccurrence } from '@/server/services/blocks';
import { NotFoundError } from '@/server/services/errors';

type Params = { seriesId: string; date: string };

function dayOf({ date }: Params) {
  const parsed = occurrenceDateSchema.safeParse(date);
  if (!parsed.success) throw new NotFoundError();
  return parsed.data;
}

export const PATCH = apiRoute<Params>(async ({ userId, request, params }) => {
  const changes = await readBody(request, updateBlockSchema);
  await updateOccurrence(userId, params.seriesId, dayOf(params), changes);
  return noContent();
});

/** Skips this one day. */
export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await skipOccurrence(userId, params.seriesId, dayOf(params));
  return noContent();
});
