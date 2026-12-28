import { afterEach, describe, expect, it } from 'vitest';

import { newEngine } from '@mandor/script/engine';

import { redactedResult } from '../../src/script/chain-output.js';
import { forgetSessionSecrets, rememberSessionSecrets } from '../../src/secret/session-secrets.js';

const SECRET = 'tok-5ecret-value';

const KEY = 'first-5ecret-line\nsecond-5ecret-line';

afterEach(() => {
    forgetSessionSecrets();
});

describe('a secret a script meets', () => {
    it('leaves in no form of the console', async () => {
        const engine = await newEngine();
        const run = await engine.runScript({
            event: 'onResponse',
            source: [
                'const headers = mandor.response.headers;',
                'const echoed = mandor.response.json();',
                'console.log(headers, headers.toObject(), JSON.stringify(headers));',
                'console.table([headers.toObject(), echoed]);',
                'console.log({ inner: new Error(echoed.token), list: [new Error(echoed.key)] });',
                'console.group(); console.log(echoed.key); console.dir(echoed); console.table(echoed);',
                'console.assert(false, echoed); console.trace(echoed.token);',
                'console.count(echoed.token); console.time(echoed.token); console.timeEnd(echoed.token);',
                'console.timeEnd(echoed.token); console.debug(echoed); console.groupEnd();',
                '(async () => { await 0; throw new Error(echoed.token); })();',
                'mandor.test(echoed.token, (done) => done(echoed));',
            ].join('\n'),
            snapshot: {
                info: { event: 'onResponse', name: 'Orders' },
                variables: [],
                response: {
                    status: 200,
                    headers: [{ name: 'x-token', value: SECRET }],
                    text: JSON.stringify({ token: SECRET, key: KEY }),
                    bodyBytes: 80,
                    timeMs: 1,
                },
            },
        });

        rememberSessionSecrets([SECRET, KEY]);

        if (!run.ok) {
            throw new Error(run.error.message);
        }

        const { error, ...output } = run.output;
        const result = redactedResult({ ...output, skipped: [], switchedOff: 0 }, {});

        expect(error).toBeUndefined();
        expect(result.logs.length).toBeGreaterThan(8);
        expect(JSON.stringify(result)).not.toContain('5ecret');
    });
});
