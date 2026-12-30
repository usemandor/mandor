import { compileSchema, loadSchemaChecker } from '@mandor/validate';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { HOST_SCHEMA, schemaCheckOf } from '../../src/engine/schema-bridge.js';
import { closeSession, newSession } from '../../src/engine/session.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';

const SCHEMA = '{"type":"object","required":["id"],"properties":{"id":{"type":"number"}}}';

/**
 * A recursive reference to itself is not seen before the checker runs out of stack, and each level
 * under it is stack the checker spends without a slow turn of the loop.
 */
const NEVER_ENDS = `{"$schema":"https://json-schema.org/draft/2019-09/schema","allOf":[${'{"allOf":['.repeat(20)}{"$recursiveRef":"#"}${']}'.repeat(20)}]}`;

// The checker is there before any test runs: a read before it loads is what the double answers.
vi.mock(import('@mandor/validate'), async (original) => {
    const real = await original();

    return { ...real, compileSchema: vi.fn(real.compileSchema) };
});

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** What the function the session gives the guest answers to `call`, as text. */
function guestAnswer(call: string): string {
    const session = newSession(wasm, 1000, {});
    const result = session.context.evalCode(
        `(() => { try { return ${call}; } catch (e) { return e.name + ': ' + e.message; } })()`,
    );
    const handle = session.context.unwrapResult(result);
    const text = session.context.getString(handle);

    handle.dispose();
    closeSession(session);

    return text;
}

describe('schemaCheckOf', () => {
    it('says the schema cannot be read while the checker has not loaded', () => {
        vi.mocked(compileSchema).mockReturnValueOnce({ ok: false, waiting: true });

        expect(JSON.parse(schemaCheckOf(SCHEMA, '{"id":7}'))).toEqual({
            unreadable: 'the schema checker has not loaded',
        });
    });

    it('answers no issue for a value that meets the schema', async () => {
        await loadSchemaChecker();

        expect(JSON.parse(schemaCheckOf(SCHEMA, '{"id":7}'))).toEqual({ issues: [] });
    });

    it('does not pass a value nested too deep to be checked', async () => {
        await loadSchemaChecker();

        const deep = `${'['.repeat(101)}${']'.repeat(101)}`;

        expect(JSON.parse(schemaCheckOf('{"type":"array"}', deep))).toEqual({
            issues: ['data nests too deep to be checked'],
        });
    });

    it('does not pass a value the checker fails on', async () => {
        await loadSchemaChecker();

        expect(JSON.parse(schemaCheckOf(NEVER_ENDS, '{}'))).toEqual({
            issues: ['data could not be checked against the schema'],
        });
    });

    it('words each issue as Postman does: data, the path, the message', async () => {
        await loadSchemaChecker();

        expect(JSON.parse(schemaCheckOf(SCHEMA, '{"id":"7"}'))).toEqual({
            issues: ['data/id must be number'],
        });
    });

    it('says why a text is no schema', async () => {
        await loadSchemaChecker();

        const answer = JSON.parse(schemaCheckOf('{', '{}')) as { unreadable?: unknown };

        expect(typeof answer.unreadable).toBe('string');
    });
});

describe('addSchemaCheck', () => {
    it('gives the guest the check under its name, two texts in and one out', async () => {
        await loadSchemaChecker();

        expect(JSON.parse(guestAnswer(`${HOST_SCHEMA}('${SCHEMA}', '{"id":7}')`))).toEqual({
            issues: [],
        });
    });

    it('throws at the guest that passes anything but two texts', () => {
        expect(guestAnswer(`${HOST_SCHEMA}({}, '{}')`)).toBe(
            'Error: A schema check reads two texts',
        );
        expect(guestAnswer(`${HOST_SCHEMA}('{}')`)).toBe('Error: A schema check reads two texts');
        expect(guestAnswer(`${HOST_SCHEMA}('{}', 7)`)).toBe(
            'Error: A schema check reads two texts',
        );
    });
});

describe('a schema that calls a model', () => {
    const models = new Map([['Hero', SCHEMA]]);
    const call = '{"$ref":"Hero"}';

    it('is checked against the model of the workspace', () => {
        expect(JSON.parse(schemaCheckOf(call, '{}', models))).toEqual({
            issues: [expect.stringContaining('id')],
        });
        expect(JSON.parse(schemaCheckOf(call, '{"id":7}', models))).toEqual({ issues: [] });
    });

    it('does not pass while the model it calls is not there', () => {
        expect(JSON.parse(schemaCheckOf(call, '{}'))).toEqual({
            issues: ['data was not checked against "Hero": no model is called that'],
        });
    });

    it('does not pass by a model that is there and cannot be read, and says so', () => {
        const blank = new Map([['Hero', '']]);

        expect(JSON.parse(schemaCheckOf(call, '{}', blank))).toEqual({
            issues: ['data was not checked against "Hero": it cannot be read as a schema'],
        });
    });
});
