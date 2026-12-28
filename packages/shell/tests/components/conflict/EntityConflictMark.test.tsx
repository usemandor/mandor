import type { ConflictSummary } from '@mandor/ipc';
import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EntityConflictMark } from '../../../src/components/conflict/EntityConflictMark.js';
import { shellStore } from '../../../src/shell-store.js';

const ENTITY = { area: 'doc', name: 'guia.md', workspaceId: 'payments' } as const;

const CLASH: ConflictSummary = {
    at: '2026-10-07T10:00:00.000Z',
    entity: ENTITY,
    id: 'aaaaaaaaaaaaaaaa',
    name: 'guia',
    open: 1,
    place: {},
    sections: [],
    source: 'merge',
};

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

function draw() {
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <EntityConflictMark entity={ENTITY} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the mark of an entity in conflict (EntityConflictMark)', () => {
    it('is worn while the entity waits for an answer', () => {
        shellStore.getState().setConflicts([CLASH]);
        draw();

        expect(screen.getByRole('img', { name: 'Tiene un conflicto' })).toBeInTheDocument();
    });

    it('is not there while nothing clashes on it', () => {
        draw();

        expect(screen.queryByRole('img')).toBeNull();
    });
});
