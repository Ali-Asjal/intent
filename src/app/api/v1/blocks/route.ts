import { blockRangeSchema, createBlockSchema } from '@/contracts/blocks';
import { apiRoute, noContent, readBody, readQuery } from '@/server/api/http';
import { createBlock, listBlocks } from '@/server/services/blocks';

export const GET = apiRoute(async ({ userId, request }) => {
  const { from, to } = readQuery(request, blockRangeSchema);
  return Response.json({ blocks: await listBlocks(userId, from, to) });
});

export const POST = apiRoute(async ({ userId, request }) => {
  await createBlock(userId, await readBody(request, createBlockSchema));
  return noContent();
});
