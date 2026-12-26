import { describe, expect, it } from 'vitest';

import { importProblemSchema, type ImportProblem } from '../../src/import/import-problem.js';

const PROBLEMS: ImportProblem[] = [
    { code: 'cut', syntax: 'json', line: 12 },
    { code: 'broken', syntax: 'yaml', line: 0 },
    { code: 'unknown' },
    { code: 'too-slow' },
    { code: 'too-much-memory' },
    { code: 'locked' },
    { code: 'missing' },
    { code: 'no-room' },
    { code: 'workspace-gone' },
    { code: 'too-big', limit: 268_435_456 },
    { code: 'refused', format: 'openapi', detail: 'info is required' },
    { code: 'newer', format: 'insomnia' },
    { code: 'other-app', app: 'async' },
    { code: 'failed', detail: 'the disk said no' },
];

describe('why a document did not get in', () => {
    it.each(PROBLEMS)('crosses as $code', (problem) => {
        expect(importProblemSchema.parse(problem)).toEqual(problem);
    });

    it('refuses a code nobody declared, and a field that is not of its code', () => {
        const unknown = importProblemSchema.safeParse({ code: 'melted' });
        const extra = importProblemSchema.safeParse({ code: 'locked', path: 'C:/secrets' });

        expect(unknown.success).toBe(false);
        expect(extra.success).toBe(false);
        expect(importProblemSchema.safeParse({ code: 'too-big' }).success).toBe(false);
    });
});
