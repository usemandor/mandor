import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { logTail } from '../../src/log/log-tail.js';

/** The ceiling the logger rotates at: the largest log there is to read. */
const CEILING = 2 * 1024 * 1024;

let dir = '';
let file = '';

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-log-tail-'));
    file = join(dir, 'mandor.log');
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

function numbered(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `line ${String(index + 1)}`);
}

describe('the tail of the log', () => {
    it('gives the last lines in the order they were written', async () => {
        await writeFile(file, `${numbered(5).join('\n')}\n`, 'utf8');

        await expect(logTail(file, 3)).resolves.toEqual(['line 3', 'line 4', 'line 5']);
    });

    it('gives every line when the log holds fewer than were asked for', async () => {
        await writeFile(file, numbered(3).join('\n'), 'utf8');

        await expect(logTail(file, 200)).resolves.toEqual(['line 1', 'line 2', 'line 3']);
    });

    /** A blank line says nothing, so it must not take the place of one that does. */
    it('leaves blank lines out and the carriage return of a file written on Windows', async () => {
        await writeFile(file, 'first\r\n\r\nsecond\r\n\n   \nthird\r\n', 'utf8');

        await expect(logTail(file, 2)).resolves.toEqual(['second', 'third']);
    });

    it('keeps the accents and the other scripts of a line whole', async () => {
        await writeFile(file, 'sesión cerrada\n日本語 ok\n', 'utf8');

        await expect(logTail(file, 2)).resolves.toEqual(['sesión cerrada', '日本語 ok']);
    });

    it.each([0, -3])('gives nothing when asked for %i lines', async (asked) => {
        await writeFile(file, numbered(4).join('\n'), 'utf8');

        await expect(logTail(file, asked)).resolves.toEqual([]);
    });

    it('gives nothing for a log that does not exist yet', async () => {
        await expect(logTail(join(dir, 'missing.log'), 200)).resolves.toEqual([]);
    });

    /** A path that is not a file cannot be read; the report goes on without the log. */
    it('gives nothing for a log it cannot read', async () => {
        await mkdir(file);

        await expect(logTail(file, 200)).resolves.toEqual([]);
    });

    it('gives only the last lines of a log at its ceiling', async () => {
        const lines = Array.from(
            { length: 21_000 },
            (_, index) =>
                `2026-01-01T00:00:00.000Z info line ${String(index).padStart(6, '0')} ${'x'.repeat(70)}`,
        );

        await writeFile(file, `${lines.join('\n')}\n`, 'utf8');

        const tail = await logTail(file, 200);

        expect((await stat(file)).size).toBeGreaterThanOrEqual(CEILING);
        expect(tail).toHaveLength(200);
        expect(tail[0]).toBe(lines[20_800]);
        expect(tail.at(-1)).toBe(lines[20_999]);
    });
});
