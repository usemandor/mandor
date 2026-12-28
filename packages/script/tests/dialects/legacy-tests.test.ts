import { beforeAll, describe, expect, it } from 'vitest';

import { translateScript } from '../../src/dialects/translate-script.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import { outputOf } from '../engine/guest/support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

function translated(source: string): string {
    return translateScript(source).text;
}

/** The names of the cases the bulb leaves marked, as written. */
function marked(source: string): string[] {
    return translateScript(source).untranslated.map(({ from, to }) => source.slice(from, to));
}

/** What `legacy-tests` makes of `tests[name] = value`, the case of the older API of Postman. */
describe('a case written into tests', () => {
    it.each([
        [
            'tests["status"] = responseCode.code === 200;',
            'mandor.test("status", () => mandor.expect(mandor.response.status === 200).to.be.ok);',
        ],
        [
            "tests['in ' + name] = (responseTime < 500)",
            "mandor.test('in ' + name, () => mandor.expect(mandor.response.time < 500).to.be.ok)",
        ],
        ['tests.ok = true;', "mandor.test('ok', () => mandor.expect(true).to.be.ok);"],
        [
            'tests.ok = responseBody',
            "mandor.test('ok', () => mandor.expect(mandor.response.text()).to.be.ok)",
        ],
        [
            'seen.at.first = 1; seen.ok = 1; last = 2; tests.ok = last;',
            "seen.at.first = 1; seen.ok = 1; last = 2; mandor.test('ok', () => mandor.expect(last).to.be.ok);",
        ],
        [
            'if (a) { tests["x"] = true; } else if (b) { tests["x"] = false; } else { tests["x"] = c; }',
            'if (a) { mandor.test("x", () => mandor.expect(true).to.be.ok); } else if (b) { mandor.test("x", () => mandor.expect(false).to.be.ok); } else { mandor.test("x", () => mandor.expect(c).to.be.ok); }',
        ],
        [
            'for (const item of list) { tests[item.name] = item.ok; }',
            'for (const item of list) { mandor.test(item.name, () => mandor.expect(item.ok).to.be.ok); }',
        ],
    ])('is a case of mandor: %s', (from, to) => {
        expect(translated(from)).toBe(to);
        expect(marked(from)).toEqual([]);
    });

    it.each([
        'tests["a"] = false; tests["a"] = true;',
        'tests["a"] = false; if (ok) { tests.a = true; }',
        'try { tests["a"] = ok; } catch (e) { tests["a"] = false; }',
        'if (ok) { tests["a"] = 1; tests["a"] = 2; }',
        'for (const x of list) { tests["a"] = x; }',
        'while (more()) tests["a"] = next();',
        'list.forEach((x) => { tests["a"] = x.ok; });',
        '_.each(list, function (x) { tests.a = x; });',
        'function check(x) { tests["a"] = x; }',
    ])('stays marked where a name may be written twice, and only the last counts: %s', (source) => {
        expect(translated(source)).toBe(source);
        expect(marked(source)).not.toEqual([]);
    });

    it.each([
        'tests["a"] = await check();',
        'tests["a"] = (1, 0);',
        'tests["a"] += 1;',
        'const last = tests["a"] = true;',
        'check(tests["a"]);',
        'Object.keys(tests);',
        'tests = null; tests["a"] = 1;',
        'tests["a"] = // why\n    true;',
        'tests[/* case */ name] = true;',
    ])('is left alone when it is no plain case: %s', (source) => {
        expect(translated(source)).toBe(source);
    });

    it('passes and fails in mandor as it did there', async () => {
        const source = 'tests["yes"] = 1;\ntests["no"] = "";\ntests.also = [];';
        const { error, tests } = await outputOf(wasm, translated(source));

        expect(error).toBeUndefined();
        expect(tests.map(({ name, passed }) => [name, passed])).toEqual([
            ['yes', true],
            ['no', false],
            ['also', true],
        ]);
    });
});
