import { describe, expect, it } from 'vitest';

import {
    scriptsClearVariablesRequestSchema,
    scriptsDropVariableRequestSchema,
    scriptsReadVariablesRequestSchema,
    scriptsReadVariablesResultSchema,
} from '../../src/index.js';

describe('the channels of what scripts set', () => {
    it.each([
        ['clears', scriptsClearVariablesRequestSchema],
        ['reads', scriptsReadVariablesRequestSchema],
    ])('%s one workspace, named, and never an origin', (_verb, schema) => {
        expect(schema.safeParse({ workspaceId: 'ws' }).success).toBe(true);
        expect(schema.safeParse({ workspaceId: '' }).success).toBe(false);
        expect(schema.safeParse({ workspaceId: '../ws' }).success).toBe(false);
        expect(schema.safeParse({ workspaceId: 'ws', origin: 'x' }).success).toBe(false);
    });

    it('drops one name in one environment, or in none', () => {
        const request = { workspaceId: 'ws', environmentId: 'dev', name: 'token' };

        expect(scriptsDropVariableRequestSchema.safeParse(request).success).toBe(true);
        expect(
            scriptsDropVariableRequestSchema.safeParse({ ...request, environmentId: null }).success,
        ).toBe(true);
        expect(scriptsDropVariableRequestSchema.safeParse({ ...request, name: '' }).success).toBe(
            false,
        );
    });

    it('answers previews by environment, and never a text longer than one', () => {
        const answer = (preview: string) => ({
            ok: true,
            value: { environments: { '': [{ name: 'token', preview }] } },
        });

        expect(scriptsReadVariablesResultSchema.safeParse(answer('abc')).success).toBe(true);
        expect(scriptsReadVariablesResultSchema.safeParse(answer('x'.repeat(257))).success).toBe(
            false,
        );
    });
});
