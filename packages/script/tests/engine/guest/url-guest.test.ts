import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const PARTS = [
    'href',
    'origin',
    'protocol',
    'username',
    'password',
    'host',
    'hostname',
    'port',
    'pathname',
    'search',
    'hash',
] as const;

const INPUTS = ['https://u:p@Exämple.com:8080/a b/../c?q=á&q=2#f g', '//other/x', '../up', '?only'];
const BASE = 'http://base.test/dir/page';
const WRITTEN = ['', 'x', 'a b', '8443', 'ftp:', '?n=1&n=2', '#z', '//h', '@:/?'];

const PIECES = [
    'http',
    's',
    ':',
    '/',
    '//',
    '?',
    '#',
    '@',
    '.',
    '..',
    ' ',
    '%',
    '2e',
    'a',
    'á',
    '😀',
];
const MORE = ['=', '&', '[', ']', '::1', '80', '\\', '"', '<', '|', '^', '`', '\t', 'ftp', 'file'];

type Part = (typeof PARTS)[number];

function randomInput(): string {
    const pieces = [...PIECES, ...MORE];
    const length = 1 + Math.floor(Math.random() * 9);

    return Array.from(
        { length },
        () => pieces[Math.floor(Math.random() * pieces.length)] ?? 'a',
    ).join('');
}

/** What Node makes of a text against the base, or that it is no URL. */
function readInNode(input: string): string {
    const url = URL.parse(input, BASE);

    return url === null ? 'none' : PARTS.map((part) => url[part]).join(' ');
}

/** What Node says of `url` after writing each value into one part, one line each. */
function writesOf(url: URL, part: Exclude<Part, 'origin'>): string[] {
    return WRITTEN.map((value) => {
        try {
            url[part] = value;
        } catch {
            // An href that is no URL throws in both.
        }

        return `${part}=${value}: ${url.href} ${url.searchParams.toString()}`;
    });
}

/** What Node says of each part after each write, one line each. */
function inNode(input: string): string[] {
    const url = new URL(input, BASE);
    const read = PARTS.map((part) => url[part]).join(' ');

    return [
        read,
        ...PARTS.filter((one) => one !== 'origin').flatMap((part) => writesOf(url, part)),
    ];
}

function inGuest(input: string): string {
    return `const url = new URL(${JSON.stringify(input)}, ${JSON.stringify(BASE)});
    const parts = ${JSON.stringify(PARTS)};
    console.log(parts.map((part) => url[part]).join(' '));
    for (const part of parts.filter((one) => one !== 'origin')) {
        for (const value of ${JSON.stringify(WRITTEN)}) {
            try { url[part] = value; } catch {}
            console.log(part + '=' + value + ': ' + url.href + ' ' + url.searchParams.toString());
        }
    }`;
}

describe('URL', () => {
    it.each(INPUTS)('reads and writes each part of %s as Node does', async (input) => {
        await expect(consoleOf(wasm, inGuest(input))).resolves.toEqual(inNode(input));
    });

    it('reads any text as Node does, at random', async () => {
        const inputs = Array.from({ length: 300 }, randomInput);
        const read = await consoleOf(
            wasm,
            `const parts = ${JSON.stringify(PARTS)};
            for (const input of ${JSON.stringify(inputs)}) {
                const url = URL.parse(input, ${JSON.stringify(BASE)});
                console.log(url === null ? 'none' : parts.map((part) => url[part]).join(' '));
            }`,
        );

        expect(read).toEqual(inputs.map(readInNode));
    });

    it('keeps its searchParams in step, both ways', async () => {
        await expect(
            consoleOf(
                wasm,
                `const url = new URL('https://a.test/?a=1');
                const params = url.searchParams;
                params.set('b', 'x y'); params.append('a', 2); params.delete('a');
                console.log(url.href);
                url.search = 'c=3';
                console.log(params.get('c'), [...params.keys()], JSON.stringify({ url }));`,
            ),
        ).resolves.toEqual(['https://a.test/?b=x+y', '3 ["c"] {"url":"https://a.test/?c=3"}']);
    });

    it('fails for what is no URL, and canParse and parse say so', async () => {
        await expect(
            consoleOf(
                wasm,
                `try { new URL('nope'); } catch (e) { console.log(e.name, e.message); }
                console.log(URL.canParse('nope'), URL.canParse('x', 'https://a.test'), URL.parse('nope'));`,
            ),
        ).resolves.toEqual(['TypeError Invalid URL', 'false true null']);
    });
});
