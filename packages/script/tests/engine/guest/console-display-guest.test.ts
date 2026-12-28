import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { lineOf, outputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('what the console shows inside a value', () => {
    it('names the errors in an object, a list and a Map', async () => {
        expect(await lineOf(wasm, '{ e: new TypeError("inside") }')).toBe(
            '{"e":"TypeError: inside"}',
        );
        expect(await lineOf(wasm, '[new Error("a")]')).toBe('["Error: a"]');
        expect(await lineOf(wasm, 'new Map([["k", new Error("b")]])')).toBe('[["k","Error: b"]]');
    });

    it('shows the members that JSON would leave out, and what they are', async () => {
        const line = await lineOf(
            wasm,
            '{ a: undefined, b: function send() {}, c: Symbol("s"), d: () => 1 }',
        );

        expect(line).toBe('{"a":undefined,"b":[Function send],"c":Symbol(s),"d":[Function d]}');
        expect(await lineOf(wasm, '[undefined, null, [() => 1]]')).toBe(
            '[undefined,null,[[Function]]]',
        );
    });

    it('leaves a text that looks like one of its marks as the script wrote it', async () => {
        const mark = String.fromCharCode(0xe000);

        expect(await lineOf(wasm, `["${mark}0", undefined]`)).toBe(`["${mark}0",undefined]`);
    });

    it('keeps the value a script writes to a variable as JSON', async () => {
        const output = await outputOf(
            wasm,
            'mandor.variables.set("v", { a: undefined, b: 1, e: new Error("x") });',
        );

        expect(output.effects).toEqual([{ kind: 'var', name: 'v', value: '{"b":1,"e":{}}' }]);
    });
});
