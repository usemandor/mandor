import { httpSendOf, SNIPPET_TARGETS } from '@mandor/schema';
import { writeGlobals } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import {
    hiddenStandIns,
    leftUnfilled,
    standInOf,
} from '../../src/codegen/short-secret-stand-ins.js';
import { resolvedRequestOf } from '../../src/request/resolve-request.js';
import { sessionSecrets } from '../../src/secret/session-secrets.js';
import {
    asked,
    codeOf,
    type Fields,
    line,
    PIN,
    placeOf,
    secret,
    useShortSecrets,
    written,
} from './support/short-secret-harness.js';

const held = useShortSecrets();

/** A value of characters a url writes in other ways. */
const SPACED = 'k 7/q?';

/** Every way the value could be read back out of a text. */
function spellings(value: string): string[] {
    return [
        value,
        encodeURIComponent(value),
        new URLSearchParams([['', value]]).toString().slice(1),
        Buffer.from(value).toString('base64'),
        Buffer.from(`ana:${value}`).toString('base64'),
    ];
}

function expectHidden(code: string, value: string) {
    for (const spelling of spellings(value)) {
        expect(code).not.toContain(spelling);
    }

    expect(code).toContain('[redacted]');
}

const HOME = 'http://api.test/';

const PLACES: [string, Fields][] = [
    ['a header', { url: HOME, headers: [line('X-Trace', '{{token}}')] }],
    ['the query', { url: HOME, query: [line('q', '{{token}}')] }],
    ['a path parameter', { url: `${HOME}items/:id`, pathParams: [line('id', '{{token}}')] }],
    [
        'a JSON body',
        { url: HOME, method: 'POST', body: { type: 'json', content: '{"t":"{{token}}"}' } },
    ],
    [
        'a form',
        {
            url: HOME,
            method: 'POST',
            body: { type: 'form', fields: [{ ...line('t', '{{token}}'), kind: 'text' }] },
        },
    ],
    [
        'a urlencoded body',
        {
            url: HOME,
            method: 'POST',
            body: { type: 'urlencoded', fields: [line('t', '{{token}}')] },
        },
    ],
    ['Basic', { url: HOME, auth: { type: 'basic', username: 'ana', password: '{{token}}' } }],
    ['Bearer', { url: HOME, auth: { type: 'bearer', token: '{{token}}' } }],
    [
        'an API key',
        { url: HOME, auth: { type: 'apikey', name: 'X-K', value: '{{token}}', in: 'header' } },
    ],
];

describe('a secret too short to be searched for, in the code of a request', () => {
    it.each(PLACES)('is hidden in %s, in every language', async (_where, fields) => {
        for (const value of [PIN, SPACED]) {
            held.kept.token = value;

            const codes = await Promise.all(
                SNIPPET_TARGETS.map((target) => codeOf(held, fields, target)),
            );

            expectHidden(codes.join('\n'), value);
        }
    });

    it('is hidden where it is the port, and the code is still written', async () => {
        const code = await codeOf(held, { url: 'http://localhost:{{port}}/a' });

        expectHidden(code, '3000');
        expect(code).toContain('http://localhost:[redacted]/a');
    });

    it('is hidden where it is a number of a JSON body, which stays a number', async () => {
        held.kept.token = '4207';

        const body = { type: 'json' as const, content: '{"n":{{token}}}' };
        const code = await codeOf(held, { url: HOME, method: 'POST', body });

        expectHidden(code, '4207');
        expect(code).toContain('{"n":[redacted]}');
    });

    /** A part of an IP address takes no number a port does. */
    it('keeps its name where nothing but the value itself would fit', async () => {
        const code = await codeOf(held, { url: 'http://127.0.0.{{last}}/a' });

        expect(code).toContain('http://127.0.0.{{last}}/a');
        expect(code).not.toContain('127.0.0.1');
    });

    it('is hidden when it is a global, when it is handed and when a script set it', async () => {
        await writeGlobals(held.root, { variables: [secret('globalKey')] });
        held.kept.globalKey = 'gl0b';

        expectHidden(
            await codeOf(held, { url: HOME, headers: [line('X', '{{globalKey}}')] }),
            'gl0b',
        );

        const header = { url: HOME, headers: [line('X', '{{token}}')] };

        expectHidden(await codeOf(held, header, 'curl', { token: 'h4nd' }), 'h4nd');

        held.script = { token: 's3t' };

        expectHidden(await codeOf(held, header), 's3t');
    });

    it('leaves a text that holds the same characters by hand as it was written', async () => {
        const code = await codeOf(held, {
            url: `${HOME}${PIN}/list`,
            headers: [line('X-Note', `the ${PIN} room`), line('X-Trace', '{{token}}')],
        });

        expect(code).toContain(`${HOME}${PIN}/list`);
        expect(code).toContain(`X-Note: the ${PIN} room`);
        expect(code).toContain('X-Trace: [redacted]');
    });

    it('refuses what a send would refuse, without saying the value', async () => {
        const result = await written(held, { url: 'nowhere {{token}}' });

        expect(result.ok).toBe(false);
        expect(JSON.stringify(result)).not.toContain(PIN);
    });

    it('adds nothing to the secrets of the session each time it is written', async () => {
        const header = { url: HOME, auth: { type: 'bearer' as const, token: '{{token}}' } };

        held.script = { token: 's3t' };
        await codeOf(held, header);

        const before = sessionSecrets().length;

        await codeOf(held, header);
        await codeOf(held, header);

        expect(sessionSecrets()).toHaveLength(before);
    });

    it('leaves a send with the value itself', async () => {
        await codeOf(held, { url: HOME, headers: [line('X-Trace', '{{token}}')] });

        const question = asked({ url: HOME, headers: [line('X-Trace', '{{token}}')] });
        const sent = await resolvedRequestOf(
            placeOf(held),
            { ...question, request: httpSendOf(question.request) },
            { tokens: 'placeholder' },
        );

        expect(sent.ok && sent.value.headers).toContainEqual(['X-Trace', PIN]);
    });
});

describe('what stands for a secret while its code is written', () => {
    it('stands only for one too short to be searched for, the same each time', () => {
        expect(standInOf('')).toBe('');
        expect(standInOf('long-enough')).toBe('long-enough');
        expect(standInOf(PIN)).toBe(standInOf(PIN));
        expect(standInOf(PIN)).not.toBe(standInOf('pin43'));
        expect(standInOf(PIN)).toMatch(/^[a-z0-9]{16,}$/u);
        expect(leftUnfilled('long-enough')).toBe('long-enough');
        expect(leftUnfilled(PIN)).toBeUndefined();
    });

    it('hides from a text only what it stood in, and not a value it left as it was', () => {
        const { stand, hide } = hiddenStandIns();
        const long = stand('long-enough') ?? '';
        const short = stand(PIN) ?? '';

        expect(long).toBe('long-enough');
        expect(hide(`${long} ${short}`)).toBe('long-enough [redacted]');
    });

    it('stands for digits with a number a port can be', () => {
        const port = Number(standInOf('3000'));

        expect(Number.isInteger(port)).toBe(true);
        expect(port).toBeGreaterThanOrEqual(10_000);
        expect(port).toBeLessThanOrEqual(65_535);
    });
});
