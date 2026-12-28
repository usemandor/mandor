import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf, outputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('the rest of the console', () => {
    it('writes debug, dirxml, dir and trace as lines of the log', async () => {
        const output = await outputOf(
            wasm,
            'console.debug("a", 1); console.dirxml("b"); console.dir({ c: 1 }, { depth: 0 }); console.trace("t");',
        );

        expect(output.logs).toEqual([
            { level: 'log', text: 'a 1' },
            { level: 'log', text: 'b' },
            { level: 'log', text: '{"c":1}' },
            { level: 'log', text: 'Trace: t' },
        ]);
        expect(output.error).toBeUndefined();
    });

    it('writes an error only for an assert that does not hold', async () => {
        const output = await outputOf(
            wasm,
            'console.assert(true, "no"); console.assert(1 === 2, "one is", { n: 1 }); console.assert(false);',
        );

        expect(output.logs).toEqual([
            { level: 'error', text: 'Assertion failed: one is {"n":1}' },
            { level: 'error', text: 'Assertion failed' },
        ]);
    });

    it('indents what is inside a group', async () => {
        const lines = await consoleOf(
            wasm,
            'console.group("g"); console.log("a\\nb"); console.groupCollapsed(); console.log("c"); console.groupEnd(); console.groupEnd(); console.groupEnd(); console.log("d");',
        );

        expect(lines).toEqual(['g', '  a\nb', '    c', 'd']);
    });

    it('counts and times under a label', async () => {
        const lines = await consoleOf(
            wasm,
            'console.count(); console.count("x"); console.count(); console.countReset(); console.count();' +
                'console.time("t"); console.timeLog("t", "mid"); console.timeEnd("t"); console.timeEnd("t");',
        );

        expect(lines).toHaveLength(7);
        expect(lines.slice(0, 4)).toEqual(['default: 1', 'x: 1', 'default: 2', 'default: 1']);
        expect(lines[4]).toMatch(/^t: \d+ ms mid$/u);
        expect(lines[5]).toMatch(/^t: \d+ ms$/u);
        expect(lines[6]).toBe('No timer named t');
    });

    it('never ends the script, whatever it is handed', async () => {
        const output = await outputOf(
            wasm,
            'const bad = new Proxy({}, { ownKeys() { throw new Error("no"); }, get() { throw new Error("no"); } });' +
                'for (const name of ["debug","table","dir","dirxml","trace","assert","group","groupCollapsed","groupEnd","count","countReset","time","timeLog","timeEnd","clear"]) { console[name](bad, bad); console[name](); }' +
                'mandor.test("after", () => {});',
        );

        expect(output.error).toBeUndefined();
        expect(output.tests).toEqual([{ name: 'after', passed: true }]);
    });
});
