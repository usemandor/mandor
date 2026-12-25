import { execFile } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);

async function find(...words: string[]) {
    const script = join(packageRoot, 'tools/build-icons.mjs');
    const { stdout } = await run(process.execPath, [script, '--find', ...words]);

    return stdout.trim().split('\n');
}

describe('npm run icons -- --find', () => {
    it('lists the Codicons a word leads to by name or alias, with what each is for', async () => {
        expect(await find('symbol-text')).toEqual(['symbol-key, symbol-text: Key symbol']);
    });

    it('reads tags and descriptions too, and takes several words', async () => {
        const lines = await find('percent', 'broadcast');

        expect(lines).toContain('percentage, sort-percentage: Percentage symbol');
        expect(lines.some((line) => line.startsWith('broadcast'))).toBe(true);
    });
});
