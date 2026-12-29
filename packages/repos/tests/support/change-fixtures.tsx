import type { ChangeDetail, ChangeDiff, ChangeSummary, ChangeTitle } from '@mandor/ipc';

import { changesPageStore } from '../../src/lib/changes-page-store.js';

export { Wrapper } from './conflict-fixtures.js';

/** A page born anew, for a test that left choices in it. */
export function forgetChanges(): void {
    changesPageStore.getState().reset();
}

export function titleOf(overrides: Partial<ChangeTitle> = {}): ChangeTitle {
    return {
        undoes: null,
        verb: 'edit',
        what: 'request',
        name: 'Get users',
        from: '',
        count: 1,
        also: null,
        more: 0,
        ...overrides,
    };
}

export function changeOf(overrides: Partial<ChangeSummary> = {}): ChangeSummary {
    return {
        id: 'a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0',
        title: titleOf(),
        author: 'Ana',
        at: '2026-10-07T10:00:00+00:00',
        unsynced: false,
        mine: false,
        ...overrides,
    };
}

export function fileOf(
    overrides: Partial<ChangeDetail['files'][number]> = {},
): ChangeDetail['files'][number] {
    return {
        workspace: 'Payments',
        collection: 'Users',
        kind: 'request',
        mark: 'modified',
        name: 'Get users',
        method: 'GET',
        added: 1,
        removed: 1,
        ...overrides,
    };
}

export function detailOfChange(overrides: Partial<ChangeDetail> = {}): ChangeDetail {
    return { ...changeOf(), files: [fileOf()], added: 1, removed: 1, ...overrides };
}

export const DIFF: ChangeDiff = {
    parts: [
        {
            name: 'url',
            rows: [
                { kind: 'removed', line: { text: 'https://old.example.com' }, before: 4 },
                { kind: 'added', line: { text: 'https://new.example.com' }, after: 4 },
                { kind: 'same', line: { text: 'token', secret: true }, before: 5, after: 5 },
            ],
        },
    ],
};
