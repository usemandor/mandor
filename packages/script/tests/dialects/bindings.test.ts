import { parse, type AnyNode, type Program } from 'acorn';
import { ancestor } from 'acorn-walk';
import { describe, expect, it } from 'vitest';

import { bindingOf } from '../../src/dialects/bindings.js';

/** For each read of `a`, where the name it means is declared, or the name when nothing declares it. */
function meant(source: string): (number | string)[] {
    const program: Program = parse(source, { ecmaVersion: 'latest' });
    const found: (number | string)[] = [];

    ancestor(program, {
        Identifier: (node, _state, ancestors: AnyNode[]) => {
            if (node.name !== 'a') {
                return;
            }

            const binding = bindingOf(node.name, ancestors);

            found.push(typeof binding === 'string' ? binding : binding.start);
        },
    });

    return found;
}

describe('the scope a name of a script belongs to', () => {
    it.each([
        ['const a = 1; a;', [6]],
        ['a;', ['a']],
        ['const a = 1; { const a = 2; a; } a;', [21, 6]],
        ['const a = 1; (function () { var a; a; }); a;', [32, 6]],
        ['if (x) { var a; } a;', [13]],
        ['(a) => a;', [1]],
        ['([b, ...a]) => a;', [8]],
        ['({ b: a = 1, ...c }) => a;', [6]],
        ['(function a() { a; });', [10]],
        ['function a() {} a;', [9]],
        ['class a {} a;', [6]],
        ['for (let a = 0; ; ) { a; }', [9]],
        ['for (const a of x) { a; }', [11]],
        ['for (const a in x) { a; }', [11]],
        ['try {} catch (a) { a; }', [14]],
        ['try {} catch { a; }', ['a']],
        ['switch (x) { case 1: const a = 1; a; }', [27]],
        ['for (x of y) { a; }', ['a']],
        ['for (;;) { a; }', ['a']],
        ['([, a]) => a;', [4]],
        ['(function () { a; });', ['a']],
        ['class K { static { let a; a; } }', [23]],
    ])('is that of the nearest declaration: %s', (source, expected) => {
        expect(meant(source)).toEqual(expected);
    });
});
