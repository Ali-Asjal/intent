import { apiRoute, noContent } from '@/server/api/http';
import { deleteBlock } from '@/server/services/blocks';

export const DELETE = apiRoute<{ blockId: string }>(async ({ userId, params }) => {
  await deleteBlock(userId, params.blockId);
  return noContent();
});
