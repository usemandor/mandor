import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('console.table', () => {
    it('draws a table of a list of objects, of an object and of plain values', async () => {
        const [list] = await consoleOf(wasm, 'console.table([{ id: 1, name: "a" }, { id: 22 }]);');
        const [named] = await consoleOf(wasm, 'console.table({ x: { n: 1 } }, ["n"]);');
        const [plain] = await consoleOf(wasm, 'console.table(["p", "q\\nr"]);');

        expect(list).toBe('(index) | id | name\n0       | 1  | a\n1       | 22 |');
        expect(named).toBe('(index) | n\nx       | 1');
        expect(plain).toBe('(index) | Values\n0       | p\n1       | q\\nr');
    });

    it('writes what is no table as a line', async () => {
        expect(await consoleOf(wasm, 'console.table(5); console.table("s");')).toEqual(['5', 's']);
    });

    it('indents every line of a table inside a group', async () => {
        const lines = await consoleOf(wasm, 'console.group(); console.table(["p"]);');

        expect(lines).toEqual(['  (index) | Values\n  0       | p']);
    });
});
