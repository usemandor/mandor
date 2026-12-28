import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ensureRule } from '../../src/repo/ensure-rule.js';

let dir: string;
let file: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-ensure-rule-'));
    file = join(dir, 'exclude');
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('a rule made sure of in an ignore file (ensureRule)', () => {
    it('writes the file with the rule when there is none', async () => {
        await ensureRule(file, '.mandor/');

        expect(await readFile(file, 'utf8')).toBe('.mandor/\n');
    });

    it('adds the rule on a line of its own after what the file already says', async () => {
        await writeFile(file, '# local\nbuild/', 'utf8');

        await ensureRule(file, '.mandor/');

        expect(await readFile(file, 'utf8')).toBe('# local\nbuild/\n.mandor/\n');
    });

    it('leaves the file as it is when a line already is the rule', async () => {
        await writeFile(file, 'build/\r\n  .mandor/  \r\n', 'utf8');

        await ensureRule(file, '.mandor/');

        expect(await readFile(file, 'utf8')).toBe('build/\r\n  .mandor/  \r\n');
    });

    it('adds the rule when it is only mentioned inside another line', async () => {
        await writeFile(file, '# not .mandor/\nsub/.mandor/\n', 'utf8');

        await ensureRule(file, '.mandor/');

        expect(await readFile(file, 'utf8')).toBe('# not .mandor/\nsub/.mandor/\n.mandor/\n');
    });

    it('fails on a file it cannot read instead of writing it back with only the rule', async () => {
        await mkdir(file);

        await expect(ensureRule(file, '.mandor/')).rejects.toThrow();
    });
});
