import { MessagesProvider } from '@mandor/i18n';
import type { ConflictDetail, ConflictRow, ConflictSummary } from '@mandor/ipc';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import type { ReactNode } from 'react';

import { conflictsPageStore } from '../../src/lib/conflicts-page-store.js';

const TOAST_WORDS = { close: 'Close', label: 'Notice', region: 'Notices' };

export function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={TOAST_WORDS}>{children}</ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** A page born anew, for a test that left picks in it. */
export function forgetPage(): void {
    conflictsPageStore.setState(conflictsPageStore.getInitialState(), true);
}

const AT = '2026-10-07T10:00:00.000Z';

export function summaryOf(overrides: Partial<ConflictSummary> = {}): ConflictSummary {
    return {
        id: 'aaaaaaaaaaaaaaaa',
        entity: { area: 'collections', workspaceId: 'payments', path: 'users/get' },
        name: 'Get users',
        sections: ['url'],
        source: 'merge',
        at: AT,
        place: { workspace: 'Payments', collection: 'Users' },
        method: 'GET',
        open: 1,
        ...overrides,
    };
}

export function line(text: string): Extract<ConflictRow, { line: unknown }> {
    return { line: { text } };
}

export function clash(
    units: string[],
    ours: string[],
    theirs: string[],
    canBoth = false,
): Extract<ConflictRow, { units: string[] }> {
    return {
        units,
        ours: ours.map((text) => ({ text })),
        theirs: theirs.map((text) => ({ text })),
        canBoth,
    };
}

/** A request whose URL both sides changed, and a header only the other one added. */
export function detailOf(overrides: Partial<ConflictDetail> = {}): ConflictDetail {
    return {
        id: 'aaaaaaaaaaaaaaaa',
        entity: { area: 'collections', workspaceId: 'payments', path: 'users/get' },
        name: 'Get users',
        ours: { author: 'Alex', at: AT },
        theirs: { author: 'Ana', at: AT },
        parts: [
            { name: 'url', rows: [clash(['url'], ['/v2/users'], ['/v3/users'])] },
            { name: 'headers', rows: [{ line: { text: 'Accept: */*' }, merged: true }] },
        ],
        units: [{ id: 'url', stamp: 's1' }],
        result: [
            { name: 'url', lines: [{ text: '/v2/users' }] },
            { name: 'headers', lines: [{ text: 'Accept: */*' }] },
        ],
        ...overrides,
    };
}
