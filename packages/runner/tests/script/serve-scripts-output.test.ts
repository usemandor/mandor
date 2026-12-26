import { SCRIPT_LIMITS } from '@mandor/script';
import { describe, expect, it } from 'vitest';

import { serveScripts } from '../../src/script/serve-scripts.js';
import { EMPTY, engineOf, newPort, RUN, saying } from './fixtures/script-server.js';

describe('the size of what a script hands over', () => {
    it('answers with an error, and does not send it, when the output passes the limit', async () => {
        const { port, posted, receive } = newPort();
        // 3 bytes per character: fewer characters than the limit, more bytes.
        const text = '€'.repeat(Math.ceil(SCRIPT_LIMITS.outputBytes / 3) + 1);

        expect(text.length).toBeLessThan(SCRIPT_LIMITS.outputBytes);

        serveScripts({ port, engine: engineOf(() => saying(text)) });
        receive(RUN);

        await expect.poll(() => posted).toHaveLength(1);
        expect(posted[0]).toMatchObject({ kind: 'failed', error: { errorName: 'OutputTooLarge' } });
        expect(posted[0]).not.toHaveProperty('output');
    });

    it('measures the output against what the run came with, when it says it', async () => {
        const { port, posted, receive } = newPort();

        serveScripts({ port, engine: engineOf(() => saying('x'.repeat(2048))) });
        receive({ ...RUN, outputBytes: 1024 });
        receive({ ...RUN, runId: 'r2', outputBytes: 4096 });

        await expect.poll(() => posted).toHaveLength(2);
        expect(posted[0]).toMatchObject({
            kind: 'failed',
            error: {
                message: 'The output is bigger than 1 kB',
                errorName: 'OutputTooLarge',
                limit: 1024,
            },
        });
        expect(posted[1]).toMatchObject({ kind: 'done', runId: 'r2' });
    });

    it('takes an output of exactly the limit in bytes', async () => {
        const { port, posted, receive } = newPort();
        const bare = Buffer.byteLength(
            JSON.stringify({ ...EMPTY, logs: [{ level: 'log', text: '' }] }),
        );
        const text = 'x'.repeat(SCRIPT_LIMITS.outputBytes - bare);

        serveScripts({ port, engine: engineOf(() => saying(text)) });
        receive(RUN);

        await expect.poll(() => posted).toHaveLength(1);
        expect(posted[0]).toHaveProperty('output');
        expect(Buffer.byteLength((posted[0] as { output: string }).output)).toBe(
            SCRIPT_LIMITS.outputBytes,
        );
    });
});
