import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { toolArguments, watchUpdates } from '../../../src/mcp/input-schema.js';

const SHAPE = { environment: z.string().optional(), tags: z.string().optional() };

function refusalOf(sent: Record<string, unknown>, shape: z.ZodRawShape = SHAPE) {
    return toolArguments(shape).safeParse(sent).error?.issues[0]?.message;
}

describe('the arguments of a tool', () => {
    // Whichever server started last in this worker left its own check behind.
    beforeEach(() => {
        watchUpdates(() => false);
    });

    it.each([
        ['env', 'environment'],
        ['TAGS', 'tags'],
        ['tag', 'tags'],
    ])('takes "%s" for a way to write "%s"', (sent, meant) => {
        expect(refusalOf({ [sent]: 'x' })).toBe(
            `Unknown field "${sent}". Did you mean "${meant}"?`,
        );
    });

    it('says what a tool takes when nothing resembles, or that it takes nothing', () => {
        expect(refusalOf({ zz: 1 })).toBe('Unknown field "zz". It takes: environment, tags.');
        expect(refusalOf({ zz: 1 }, {})).toBe('Unknown field "zz". It takes no field.');
    });

    it('leaves every other refusal as it was', () => {
        expect(refusalOf({ tags: 1 })).toContain('expected string');
    });

    it('says the program was installed again once it was', () => {
        watchUpdates(() => true);

        expect(refusalOf({ zz: 1 })).toContain(
            'Mandor was updated since this server started: restart the session.',
        );
    });
});
