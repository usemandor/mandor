import { composeScope, resolveText } from '@mandor/vars';
import { beforeAll, describe, expect, it } from 'vitest';

import { VARIABLES_GUEST } from '../../../src/engine/guest/variables-guest.js';
import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf, outputOf } from './support.js';
import { lineOf } from '../../support/line-of.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

const SNAPSHOT = {
    variables: [
        { name: 'host', value: 'example.com' },
        { name: 'empty', value: '' },
        { name: 'token', withheld: true as const },
    ],
};

async function lines(source: string): Promise<string[]> {
    return await consoleOf(wasm, source, SNAPSHOT);
}

describe('variables of the guest', () => {
    it('is plain text with nothing that would break the assembly of the source', () => {
        expect(VARIABLES_GUEST).not.toMatch(/`|\$\{/u);
    });

    describe('get and has', () => {
        it('gives the value of a variable of the snapshot, empty included', async () => {
            expect(
                await lines(
                    'console.log(mandor.variables.get("host"), "|" + mandor.variables.get("empty") + "|");',
                ),
            ).toEqual(['example.com ||']);
        });

        it('gives undefined for what is not there, and false for has', async () => {
            expect(
                await lines(
                    'console.log(String(mandor.variables.get("nope")), mandor.variables.has("nope"), mandor.variables.has("host"));',
                ),
            ).toEqual(['undefined false true']);
        });

        it('does not find a name that an object would have', async () => {
            expect(
                await lines(
                    'console.log(String(mandor.variables.get("constructor")), mandor.variables.has("toString"), mandor.variables.has("__proto__"));',
                ),
            ).toEqual(['undefined false false']);
        });

        it('gives undefined for a secret with one line in the console, and true for has', async () => {
            const output = await outputOf(
                wasm,
                'console.log(String(mandor.variables.get("token")), String(mandor.variables.get("token")), mandor.variables.has("token"));',
                SNAPSHOT,
            );

            expect(output.logs).toEqual([
                { level: 'warn', notice: 'secret-unreadable', params: { name: 'token' } },
                { level: 'log', text: 'undefined undefined true' },
            ]);
        });

        it('reads the name as text', async () => {
            expect(
                await lines('console.log(mandor.variables.get({ toString: () => "host" }));'),
            ).toEqual(['example.com']);
        });
    });

    describe('set', () => {
        it('writes an effect and shows the value to the next get', async () => {
            const output = await outputOf(
                wasm,
                'mandor.variables.set("host", "other"); console.log(mandor.variables.get("host"), mandor.variables.has("host"));',
                SNAPSHOT,
            );

            expect(output.effects).toEqual([{ kind: 'var', name: 'host', value: 'other' }]);
            expect(lineOf(output.logs[0])).toBe('other true');
        });

        it('keeps one effect for a name written twice, with the last value, in the first place', async () => {
            const output = await outputOf(
                wasm,
                'mandor.variables.set("a", "1"); mandor.variables.set("b", "2"); mandor.variables.set("a", "3");',
            );

            expect(output.effects).toEqual([
                { kind: 'var', name: 'a', value: '3' },
                { kind: 'var', name: 'b', value: '2' },
            ]);
        });

        it('writes a value that is no string as the console would show it', async () => {
            const output = await outputOf(
                wasm,
                'mandor.variables.set("n", 1); mandor.variables.set("o", { a: 1 }); mandor.variables.set("u", undefined);',
            );

            expect(output.effects.map((effect) => ('value' in effect ? effect.value : ''))).toEqual(
                ['1', '{"a":1}', 'undefined'],
            );
        });

        it('lets a script read what it wrote over a secret', async () => {
            expect(
                await lines(
                    'mandor.variables.set("token", "mine"); console.log(mandor.variables.get("token"));',
                ),
            ).toEqual(['mine']);
        });

        it('writes the names that would reach a prototype as ordinary names, for main to refuse', async () => {
            const output = await outputOf(
                wasm,
                'mandor.variables.set("__proto__", "x"); mandor.variables.set("constructor", "y"); console.log(mandor.variables.get("__proto__"));',
            );

            expect(output.effects).toEqual([
                { kind: 'var', name: '__proto__', value: 'x' },
                { kind: 'var', name: 'constructor', value: 'y' },
            ]);
            expect(lineOf(output.logs[0])).toBe('x');
        });
    });

    describe('replaceIn', () => {
        it.each([
            ['replaces a variable', '"https://{{host}}/a"', 'https://example.com/a'],
            ['replaces an empty one', '"[{{empty}}]"', '[]'],
            ['replaces every occurrence', '"{{host}}-{{host}}"', 'example.com-example.com'],
            ['leaves an unknown one as it is', '"{{nope}}"', '{{nope}}'],
            ['leaves a secret as it is', '"{{token}}"', '{{token}}'],
            ['leaves a name nobody computes', '"{{$randomColor}}"', '{{$randomColor}}'],
            ['takes the escape off a literal', '"\\\\{{host}}"', '{{host}}'],
            ['does not match a name with spaces', '"{{ host }}"', '{{ host }}'],
            ['does not match an unclosed one', '"{{host"', '{{host'],
            ['does not match an empty name', '"{{}}"', '{{}}'],
            ['finds the one inside extra braces', '"{{{host}}}"', '{example.com}'],
            ['keeps what is around', '"a {{host}} b {{nope}} c"', 'a example.com b {{nope}} c'],
        ])('%s', async (_name, source, expected) => {
            expect(await lines(`console.log(mandor.variables.replaceIn(${source}));`)).toEqual([
                expected,
            ]);
        });

        /** The guest has its own copy of the rule of a send: both answer these alike. */
        it.each([0, 1, 2, 3, 4, 5])('takes %i backslashes as a send does', async (count) => {
            const backslashes = '\\'.repeat(count);
            const template = `${backslashes}{{host}} a${backslashes}{{nope}} ${backslashes}`;
            const scope = composeScope({ environment: { host: 'example.com' } });
            const source = `console.log(mandor.variables.replaceIn(${JSON.stringify(template)}));`;

            expect(await lines(source)).toEqual([resolveText(template, scope).text]);
        });

        it('reads its argument as text', async () => {
            expect(
                await lines(
                    'console.log(mandor.variables.replaceIn(12), mandor.variables.replaceIn(undefined));',
                ),
            ).toEqual(['12 undefined']);
        });

        it('sees what the script set before', async () => {
            expect(
                await lines(
                    'mandor.variables.set("host", "new"); console.log(mandor.variables.replaceIn("{{host}}"));',
                ),
            ).toEqual(['new']);
        });

        it('does not write an effect', async () => {
            expect(
                (await outputOf(wasm, 'mandor.variables.replaceIn("{{host}}");', SNAPSHOT)).effects,
            ).toEqual([]);
        });
    });

    describe('the built-in variables in replaceIn', () => {
        const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

        function replaced(text: string): string {
            return `console.log(mandor.variables.replaceIn(${JSON.stringify(text)}));`;
        }

        it('writes a uuid, the time in seconds and a number, as a request does', async () => {
            const before = Math.floor(Date.now() / 1000);
            const [line = ''] = await lines(replaced('{{$uuid}} {{$timestamp}} {{$randomInt}}'));
            const [uuid = '', timestamp = '', number = ''] = line.split(' ');

            expect(uuid).toMatch(UUID);
            expect(Number(timestamp)).toBeGreaterThanOrEqual(before);
            expect(Number(timestamp)).toBeLessThanOrEqual(Math.floor(Date.now() / 1000));
            expect(number).toMatch(/^\d{1,4}$/u);
            expect(Number(number)).toBeLessThanOrEqual(1000);
        });

        it('writes the uuid of the text under its other names too', async () => {
            const [line = ''] = await lines(replaced('{{$uuid}} {{$guid}} {{$randomUUID}}'));
            const [uuid = '', ...others] = line.split(' ');

            expect(uuid).toMatch(UUID);
            expect(others).toEqual([uuid, uuid]);
        });

        it('gives way to what the script set under one of those names', async () => {
            const source = `mandor.variables.set('$guid', 'mine'); ${replaced('{{$guid}}')}`;

            expect(await lines(source)).toEqual(['mine']);
        });

        it('gives one value to a name within a text, and a new one to the next text', async () => {
            const [first = '', second = ''] = await lines(
                replaced('{{$uuid}}|{{$uuid}}') + replaced('{{$uuid}}'),
            );
            const [one, again] = first.split('|');

            expect(one).toMatch(UUID);
            expect(again).toBe(one);
            expect(second).not.toBe(one);
        });

        it('names one person across a text, as in a request', async () => {
            const [line = ''] = await lines(
                replaced('{{$randomFirstName}}|{{$randomLastName}}|{{$randomFullName}}'),
            );
            const [first = '', last = '', full = ''] = line.split('|');

            expect(full).toBe(`${first} ${last}`);
            expect(first).not.toContain('{{');
        });

        it('leaves a name it does not have, and an escaped one, as they were written', async () => {
            expect(await lines(replaced('{{$randomColor}} {{$nope}} \\{{$uuid}}'))).toEqual([
                '{{$randomColor}} {{$nope}} {{$uuid}}',
            ]);
        });

        it('gives way to a variable of that name, as in a request', async () => {
            expect(
                await lines(
                    'mandor.variables.set("$uuid", "mine");' + replaced('{{$uuid}} {{token}}'),
                ),
            ).toEqual(['mine {{token}}']);
        });

        it('leaves no way to the host in the hands of the script', async () => {
            expect(await lines('console.log(typeof globalThis.mandorDynamicValues);')).toEqual([
                'undefined',
            ]);
        });
    });
});
