import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

// The probe files don't exist on disk, so type-aware linting has to be off.
const eslint = new ESLint({
  overrideConfig: [{ files: ['src/**/*.ts'], ...tseslint.configs.disableTypeChecked }],
});

async function violations(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .map((message) => message.ruleId ?? message.message)
    .filter((rule) => rule.startsWith('no-restricted'));
}

const importing = (source: string) => `export * from '${source}';\n`;

describe('architecture boundaries', () => {
  it.each([
    ['src/domain/probe.ts', 'react'],
    ['src/domain/probe.ts', 'next/navigation'],
    ['src/domain/probe.ts', '@prisma/client'],
    ['src/domain/probe.ts', '../server/db'],
    ['src/domain/probe.ts', '@/media/capture'],
    ['src/media/probe.ts', 'react-dom/client'],
    ['src/media/probe.ts', '@/server/services/goals'],
    ['src/media/capture/probe.ts', '../../features/studio'],
    ['src/features/probe.ts', '@prisma/client'],
    ['src/app/probe.ts', '@/server/db/generated/prisma/client'],
  ])('stops %s importing %s', async (filePath, source) => {
    expect(await violations(filePath, importing(source))).toEqual(['no-restricted-imports']);
  });

  it.each([
    ['src/server/probe.ts', '@prisma/client'],
    ['src/features/probe.ts', 'react'],
    ['src/media/probe.ts', '@/domain/sessions'],
    ['src/app/probe.ts', '@/server/services/goals'],
  ])('lets %s import %s', async (filePath, source) => {
    expect(await violations(filePath, importing(source))).toEqual([]);
  });

  it('keeps browser APIs out of domain code', async () => {
    const code = 'export const width = () => window.innerWidth;\n';

    expect(await violations('src/domain/probe.ts', code)).toEqual(['no-restricted-globals']);
  });
});
