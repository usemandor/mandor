import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** One value of each kind, and how a copy of it is told apart from the original. */
const PROBE = `
const shared = { n: 1 };
const source = {
    plain: { a: [1, , 3], b: null, c: undefined, d: -0, e: NaN, f: 10n },
    date: new Date(5), regexp: /a+/gi, boxed: [new Number(1), new String('s'), new Boolean(false)],
    buffer: new Uint8Array([1, 2, 3]).buffer, view: new DataView(new ArrayBuffer(2)),
    floats: new Float64Array([1.5]), map: new Map([[shared, shared]]), set: new Set([shared]),
    error: new RangeError('no', { cause: shared }), twice: [shared, shared],
};
source.self = source;
const copy = structuredClone(source);
const [key, value] = [...copy.map][0];
const tags = Object.keys(source).map((name) => Object.prototype.toString.call(copy[name]));
console.log(JSON.stringify([
    tags, copy !== source, copy.self === copy, key === value, key !== shared,
    copy.twice[0] === copy.twice[1] && copy.twice[0] === key, Object.is(copy.plain.d, -0),
    1 in copy.plain.a, Object.keys(copy.plain), String(copy.regexp), copy.date.getTime(),
    [...new Uint8Array(copy.buffer)], copy.error instanceof RangeError, copy.error.message,
    copy.floats[0],
]));
`;

/** What Node answers for the same probe. */
function inNode(): string {
    let line = '';
    // The probe is a constant of this test, run by Node itself to say what it does.
    const run = Reflect.construct(Function, ['console', PROBE]) as (console: object) => void;

    run({
        log: (text: string) => {
            line = text;
        },
    });

    return line;
}

const REFUSED = [
    '() => 1',
    'Symbol("s")',
    'new WeakMap()',
    'Promise.resolve()',
    '{ deep: [() => 1] }',
];

describe('structuredClone', () => {
    it('copies each kind of value as Node does', async () => {
        await expect(consoleOf(wasm, PROBE)).resolves.toEqual([inNode()]);
    });

    it.each(REFUSED)('refuses %s', async (value) => {
        await expect(
            consoleOf(
                wasm,
                `try { structuredClone(${value}); console.log('no'); } catch (e) { console.log(e.name); }`,
            ),
        ).resolves.toEqual(['DataCloneError']);
    });
});
