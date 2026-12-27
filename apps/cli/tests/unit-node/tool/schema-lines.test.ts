import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { schemaLines } from '../../../src/tool/schema-lines.js';

/** The lines a person reads for the input of a tool with this shape, as the server publishes it. */
function lines(shape: z.ZodRawShape): string {
    return schemaLines(z.toJSONSchema(z.strictObject(shape), { io: 'input' })).join('\n');
}

describe('the input of a tool, told to a person', () => {
    it('tells each field, its type, whether it is required and what it is for', () => {
        const told = lines({
            name: z.string().describe('What it is called.'),
            count: z.number().int().default(2).optional(),
            tags: z.array(z.string()).optional(),
        });

        expect(told).toBe(
            [
                'name  string, required',
                '    What it is called.',
                'count  integer, default 2',
                'tags  list of string',
            ].join('\n'),
        );
    });

    it('tells the values an enum, a constant and a map take', () => {
        const told = lines({
            app: z.enum(['request', 'realtime']),
            on: z.literal(true).nullable(),
            variables: z.record(z.string(), z.string()),
            anything: z.unknown(),
        });

        expect(told).toContain('app  "request" | "realtime", required');
        expect(told).toContain('on  true | null, required');
        expect(told).toContain('variables  map of string, required');
        expect(told).toContain('anything  any');
    });

    it('tells a tuple by what each of its places holds', () => {
        const told = lines({ headers: z.array(z.tuple([z.string(), z.number()])).nullable() });

        expect(told).toBe('headers  list of [string, number] | null, required');
    });

    it('goes into the fields of an object, of a list of them and of a map of them', () => {
        const line = z.strictObject({ key: z.string() });
        const told = lines({
            one: line,
            many: z.array(line).nullable(),
            keyed: z.record(z.string(), line),
        });

        expect(told).toBe(
            [
                'one  object, required',
                '    key  string, required',
                'many  list of object | null, required',
                '    key  string, required',
                'keyed  map of object, required',
                '    key  string, required',
            ].join('\n'),
        );
    });

    it('tells apart the shapes a field takes, one after the other', () => {
        const told = lines({
            auth: z.union([
                z.strictObject({ type: z.literal('none') }),
                z.strictObject({ type: z.literal('bearer'), token: z.string() }),
            ]),
        });

        expect(told).toBe(
            [
                'auth  object, required',
                '    one of:',
                '    type  "none", required',
                '    or:',
                '    type  "bearer", required',
                '    token  string, required',
            ].join('\n'),
        );
    });
});
