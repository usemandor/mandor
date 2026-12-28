import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** Code units from every corner of UTF-16, lone surrogates and the NUL among them. */
const UNITS = [0, 10, 65, 127, 128, 0x7ff, 0x800, 0xd7ff, 0xd800, 0xdbff, 0xdc00, 0xfeff, 0xfffd];

function randomText(length: number): string {
    return Array.from({ length }, () =>
        String.fromCharCode(UNITS[Math.floor(Math.random() * UNITS.length)] ?? 65),
    ).join('');
}

/** Bytes that are more often broken UTF-8 than not. */
function randomBytes(length: number): number[] {
    const picks = [0, 65, 0x80, 0xbf, 0xc2, 0xe0, 0xe2, 0x82, 0xac, 0xed, 0xa0, 0xf4, 0x90, 0xff];

    return Array.from({ length }, () => picks[Math.floor(Math.random() * picks.length)] ?? 65);
}

describe('TextEncoder', () => {
    it('gives the bytes Node gives for any text', async () => {
        const texts = Array.from({ length: 80 }, (_, index) => randomText(index % 12));
        const lines = await consoleOf(
            wasm,
            `for (const text of ${JSON.stringify(texts)}) {
                console.log([...new TextEncoder().encode(text)].join());
            }`,
        );

        expect(lines).toEqual(texts.map((text) => [...new TextEncoder().encode(text)].join()));
    });

    it('writes into a view only whole characters, and says how much', async () => {
        const into = new Uint8Array(5);
        const { read, written } = new TextEncoder().encodeInto('a€😀', into);

        await expect(
            consoleOf(
                wasm,
                `const into = new Uint8Array(5);
                const made = new TextEncoder().encodeInto('a€😀', into);
                console.log(made.read, made.written, [...into].join());`,
            ),
        ).resolves.toEqual([`${String(read)} ${String(written)} ${[...into].join()}`]);
    });
});

describe('TextDecoder', () => {
    it('reads any bytes as Node does, whole or in pieces', async () => {
        const inputs = Array.from({ length: 80 }, (_, index) => randomBytes(1 + (index % 9)));
        const inNode = inputs.map((bytes) => {
            const streaming = new TextDecoder();
            const half = bytes.length >> 1;
            const first = streaming.decode(new Uint8Array(bytes.slice(0, half)), { stream: true });
            const rest = streaming.decode(new Uint8Array(bytes.slice(half)));

            return JSON.stringify([new TextDecoder().decode(new Uint8Array(bytes)), first + rest]);
        });
        const lines = await consoleOf(
            wasm,
            `for (const bytes of ${JSON.stringify(inputs)}) {
                const streaming = new TextDecoder();
                const half = bytes.length >> 1;
                const first = streaming.decode(new Uint8Array(bytes.slice(0, half)), { stream: true });
                const rest = streaming.decode(new Uint8Array(bytes.slice(half)));
                console.log(JSON.stringify([new TextDecoder().decode(new Uint8Array(bytes)), first + rest]));
            }`,
        );

        expect(lines).toEqual(inNode);
    });

    it('fails on broken bytes when fatal, and takes only UTF-8', async () => {
        await expect(
            consoleOf(
                wasm,
                `try { new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([255])); } catch (e) { console.log(e.name); }
                try { new TextDecoder('latin1'); } catch (e) { console.log(e.name); }
                const d = new TextDecoder('UTF8', { ignoreBOM: true });
                console.log(d.encoding, d.fatal, d.ignoreBOM, d.decode(new Uint8Array([239, 187, 191])).length, d.decode().length);`,
            ),
        ).resolves.toEqual(['TypeError', 'RangeError', 'utf-8 false true 1 0']);
    });
});
