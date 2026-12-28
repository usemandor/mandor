import { describe, expect, it } from 'vitest';

import { documentJsonOf } from '../../src/format/document-json.js';
import { maskNumbers } from '../../src/format/exact-numbers.js';
import { readSoleDocument } from '../../src/format/read-sole-document.js';
import type { InteropDocument } from '../../src/ir/interop-document.js';

const LONG = '12345678901234567890';

const EMPTY: InteropDocument = {
    name: 'n',
    sourceId: 'n',
    servers: [],
    security: {},
    channels: [],
    operations: [],
    defaultSecurity: [],
    payloadSchemas: {},
    notes: [],
    extras: {},
};

/** What a whole read and write of a document says of its text. */
async function rewritten(text: string): Promise<string> {
    let said: object = {};

    await readSoleDocument([{ path: 'a', text }], {
        parse: (masked) => ({ ...EMPTY, extras: { said: JSON.parse(masked) as unknown } }),
        resourcesOf: ({ extras }) => {
            said = extras['said'] as object;

            return [];
        },
    });

    return documentJsonOf(said);
}

describe('the mask of a text', () => {
    it.each([
        [`{"a":[${LONG},-${LONG}],"b":"${LONG}","c":2.50}`],
        [`a: [${LONG}, -${LONG}]\nb: '${LONG}'\nc: 2.50\n`],
    ])('keeps the digits of %j through a parse', (text) => {
        const mask = maskNumbers(text);

        expect(mask.text).not.toBe(text);
        expect(mask.restore(mask.text)).toBe(text);
    });

    it('is put back in every text, key and number of what was read', () => {
        const mask = maskNumbers(`{"a":-${LONG},"b":[1,true,null]}`);
        const read = JSON.parse(mask.text) as { a: number };
        const said = { number: read.a, text: mask.text, [String(Math.abs(read.a))]: undefined };

        expect(mask.literalOf(read.a)).toBe(`-${LONG}`);
        expect(mask.literalOf(1)).toBeUndefined();
        expect(mask.restore(said)).toEqual({
            number: `-${LONG}`,
            text: `{"a":-${LONG},"b":[1,true,null]}`,
            [LONG]: undefined,
        });
    });

    it.each(['{"a":1}', 'a: b', '{"id":"12345678901234567890"}', '{ {{x}} 1e400'])(
        'leaves %j, which has no such number, as it is',
        (text) => {
            const mask = maskNumbers(text);

            expect(mask.text).toBe(text);
            expect(mask.restore(9_000_000)).toBe(9_000_000);
            expect(mask.literalOf(9_000_000)).toBeUndefined();
        },
    );
});

describe('the digits of one document', () => {
    it('never reach what another document says', async () => {
        await rewritten(`{"id":${LONG}}`);

        expect(await rewritten('{"card":9000000000000000,"text":"19000000000000000"}')).toBe(
            '{\n  "card": 9000000000000000,\n  "text": "19000000000000000"\n}\n',
        );
    });

    it('change nothing genuine that looks like what stands for them', async () => {
        const genuine =
            '"card":900000000000001,"exp":9.00000000000001e14,' +
            String.raw`"text":"1900000000000001","escaped":"\u0039000000000000001"`;

        expect(await rewritten(`{"id":${LONG},${genuine}}`)).toBe(
            `{\n  "id": "${LONG}",\n  "card": 900000000000001,\n  "exp": 900000000000001,\n` +
                '  "text": "1900000000000001",\n  "escaped": "9000000000000001"\n}\n',
        );
    });

    it('are found in one pass, however many numbers it has', { timeout: 10_000 }, () => {
        const numbers = Array.from({ length: 100_000 }, (_, at) => `${LONG}${String(at)}`);
        const text = `[${numbers.join(',')}]`;
        const mask = maskNumbers(text);

        expect(mask.restore(mask.text)).toBe(text);
    });
});
