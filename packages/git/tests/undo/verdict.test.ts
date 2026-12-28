import { describe, expect, it } from 'vitest';

import { verdictOf } from '../../src/undo/verdict.js';

const DELETED = { path: 'a.yaml', status: 'deleted', before: 'b', after: null } as const;
const ADDED = { path: 'a.yaml', status: 'added', before: null, after: 'a' } as const;
const MODIFIED = { path: 'a.yaml', status: 'modified', before: 'b', after: 'a' } as const;

describe('what taking one file back asks for', () => {
    it('brings back a deleted file unless its place is taken', () => {
        expect(verdictOf(DELETED, null)).toBe('bring-back');
        expect(verdictOf(DELETED, 'b')).toBe('nothing');
        expect(verdictOf(DELETED, 'x')).toBe('occupied');
    });

    it('deletes what was added only while it is as it was added', () => {
        expect(verdictOf(ADDED, 'a')).toBe('delete');
        expect(verdictOf(ADDED, null)).toBe('nothing');
        expect(verdictOf(ADDED, 'x')).toBe('changed-since');
    });

    it('merges an edited file that changed since, and leaves a deleted one', () => {
        expect(verdictOf(MODIFIED, 'b')).toBe('nothing');
        expect(verdictOf(MODIFIED, 'a')).toBe('bring-back');
        expect(verdictOf(MODIFIED, 'x')).toBe('merge');
        expect(verdictOf(MODIFIED, null)).toBe('changed-since');
    });
});
