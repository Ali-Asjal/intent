import { updateBlockSchema } from '@/contracts/blocks';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { deleteBlock, updateBlock } from '@/server/services/blocks';

export const PATCH = apiRoute<{ blockId: string }>(async ({ userId, request, params }) => {
  await updateBlock(userId, params.blockId, await readBody(request, updateBlockSchema));
  return noContent();
});

export const DELETE = apiRoute<{ blockId: string }>(async ({ userId, params }) => {
  await deleteBlock(userId, params.blockId);
  return noContent();
});
