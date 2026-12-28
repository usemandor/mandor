import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import { WATCH_NAME, watchAsync } from '../../src/engine/watch-async.js';
import { consoleOf } from './guest/support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('watchAsync', () => {
    it.each([
        ['a declaration', 'async function f() {\n    return 1;\n}\nconsole.log(await f());'],
        ['an expression', 'const f = async function () { return 1; };\nconsole.log(await f());'],
        ['an arrow with a block', 'const f = async () => { return 1; };\nconsole.log(await f());'],
        ['an arrow with no block', 'const f = async x => (x);\nconsole.log(await f(1));'],
        ['a method of an object', 'console.log(await ({ async f() { return 1; } }).f());'],
        [
            'a method of a class',
            'class A { static async f() { return 1; } }\nconsole.log(await A.f());',
        ],
        ['one inside another', 'console.log(await (async () => (async () => 1)())());'],
    ])('hands the promise of %s to the watcher, which runs the same', async (_, source) => {
        const watched = watchAsync(source);

        expect(watched).toContain(WATCH_NAME);
        expect(watched.split('\n')).toHaveLength(source.split('\n').length);
        expect(await consoleOf(wasm, source)).toEqual(['1']);
    });

    it.each([
        ['has no async function', 'const f = () => 1;'],
        ['only names async in a text', 'const word = "async";'],
        ['does not parse', 'async function ('],
        ['has a generator', 'async function* f() { yield 1; }'],
        ['would not parse once rewritten', 'const a = 1\nasync () => {}'],
    ])('leaves a script that %s as it is', (_, source) => {
        expect(watchAsync(source)).toBe(source);
    });
});
