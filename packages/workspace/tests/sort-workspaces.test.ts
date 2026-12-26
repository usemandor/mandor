import { describe, expect, it } from 'vitest';

import { sortWorkspaces } from '../src/lib/sort-workspaces.js';

function workspace(name: string, modifiedAt: string | null) {
    return { id: name, kind: 'sync' as const, name, contents: null, modifiedAt };
}

const LIST = [
    workspace('zeta', '2026-01-02T00:00:00.000Z'),
    workspace('Never', null),
    workspace('ñandú', '2026-03-01T00:00:00.000Z'),
    workspace('nube', '2026-01-02T00:00:00.000Z'),
    workspace('oso', null),
];

function names(order: 'recent' | 'name', language: 'es' | 'en' = 'es'): string[] {
    return sortWorkspaces(LIST, order, language).map((each) => each.name);
}

describe('the order of the workspaces', () => {
    it('puts the last changed first, the undated last and ties by name', () => {
        expect(names('recent')).toEqual(['ñandú', 'nube', 'zeta', 'Never', 'oso']);
    });

    it('compares moments, whatever the time zone each one was written in', () => {
        const [first] = sortWorkspaces(
            [
                workspace('Tokio', '2026-03-02T01:00:00+09:00'),
                workspace('Lima', '2026-03-01T18:00:00-05:00'),
            ],
            'recent',
            'es',
        );

        expect(first?.name).toBe('Lima');
    });

    it('compares names as the language of the window does', () => {
        expect(names('name')).toEqual(['Never', 'nube', 'ñandú', 'oso', 'zeta']);
    });

    it('leaves the list it was given as it was', () => {
        names('name');

        expect(LIST[0]?.name).toBe('zeta');
    });
});
