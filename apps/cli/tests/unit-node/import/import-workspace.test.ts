import { createWorkspace } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { importWorkspace } from '../../../src/import/import-workspace.js';
import type { FoundWorkspace } from '../../../src/repos/repo-workspaces.js';

function found(origin: string, id: string, name: string): FoundWorkspace {
    return {
        repo: { origin, id: origin, root: origin, commits: true },
        workspace: createWorkspace({ id, name, kind: 'sync' }),
    };
}

const PAYMENTS = found('Local', 'payments', 'Payments');
const WORK = found('Work', 'billing', 'Payments');
const CHAT = found('Local', 'chat', 'Chat');

describe('the workspace an import lands in', () => {
    it('is the one with the name the app shows, or with its id', () => {
        expect(importWorkspace([PAYMENTS, CHAT], 'Payments')).toBe(PAYMENTS);
        expect(importWorkspace([PAYMENTS, CHAT], 'chat')).toBe(CHAT);
    });

    it('must be named', () => {
        expect(() => importWorkspace([PAYMENTS], null)).toThrow(
            'Name the workspace to import into with --workspace <name>.',
        );
    });

    it('says so when no workspace has the name', () => {
        expect(() => importWorkspace([PAYMENTS], 'Shop')).toThrow(
            'No workspace is named "Shop". Run "mandor ls" to see what there is.',
        );
    });

    /** An import writes: two workspaces with the name are never guessed between. */
    it('lists each workspace a name matches by its id, with its app and origin', () => {
        expect(() => importWorkspace([PAYMENTS, WORK], 'Payments')).toThrow(
            '"Payments" names 2 workspaces. Name one by its id, with the origin too when two share it (--origin, or origin from an agent):\n' +
                '  --workspace payments  (Payments · Request · Local)\n' +
                '  --workspace billing  (Payments · Request · Work)',
        );
    });
});
