import { MessagesProvider } from '@mandor/i18n';
import { createLocalOrigin, createOrigin } from '@mandor/schema';
import type { SyncNotice } from '@mandor/shell';
import { PageList, TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { OriginEntry } from '../src/components/panel/OriginEntry.js';
import type { OriginHealth } from '../src/lib/origin-health.js';

const LOCAL = createLocalOrigin('Local');
const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <PageList>{children}</PageList>
            </TooltipProvider>
        </MessagesProvider>
    );
}

type Shown = {
    origin?: typeof TEAM;
    health?: OriginHealth;
    notice?: SyncNotice | null;
    active?: boolean;
    renaming?: boolean;
};

function entry({
    origin = TEAM,
    health = 'reachable',
    notice = null,
    active = false,
    renaming = false,
}: Shown = {}) {
    const handlers = { onOpen: vi.fn(), onRenameCommit: vi.fn(() => true) };

    render(
        <OriginEntry
            active={active}
            health={health}
            notice={notice}
            onCheck={vi.fn()}
            onEmpty={vi.fn()}
            onOpen={handlers.onOpen}
            onRemove={vi.fn()}
            onRenameCancel={vi.fn()}
            onRenameCommit={handlers.onRenameCommit}
            onRenameRequest={vi.fn()}
            origin={origin}
            renaming={renaming}
        />,
        { wrapper: Wrapper },
    );

    return handlers;
}

describe('one origin of the page (OriginEntry)', () => {
    it('goes by its name, says where the work lives and offers the way in', () => {
        const { onOpen } = entry();
        const row = screen.getByRole('listitem', { name: 'Team' });

        expect(row).toHaveTextContent('https://github.com/team/api.git');
        fireEvent.click(within(row).getByRole('button', { name: 'Open' }));
        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it('says the open one is open instead of offering to open it', () => {
        entry({ active: true });

        expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
        expect(screen.getByText('Opened')).toBeVisible();
    });

    it('says the local one lives on this computer instead of an address', () => {
        entry({ origin: LOCAL, health: 'available' });

        expect(screen.getByText('Only on this computer')).toBeVisible();
    });

    it('paints the local one in the color of the app and a remote one by its host', () => {
        entry();

        expect(byPart('entry-icon').querySelector('[data-host]')).toHaveAttribute(
            'data-host',
            'github',
        );
    });

    it('says a failure where a narrow row drops the column of the state', () => {
        entry({ health: 'unreachable' });

        expect(byPart('entry-narrow-note')).toHaveTextContent('No response');
        expect(byPart('entry-datum')).toHaveTextContent('No response');
    });

    it('keeps the address of one that answers', () => {
        entry();

        expect(document.querySelector('[data-part="entry-narrow-note"]')).toBeNull();
        expect(byPart('entry-datum')).toHaveTextContent('Reachable');
    });

    it('says its state once, in words, and not again in the dot beside them', () => {
        entry();

        expect(byPart('status-dot')).toHaveAttribute('data-state', 'connected');
        expect(screen.queryByRole('img', { name: 'Reachable' })).toBeNull();
    });

    it.each([
        ['syncing', 'Syncing…'],
        ['syncConflict', 'There are conflicts'],
        ['syncFailed', 'Could not sync'],
    ] as const)(
        'says %s in place of the health when the origin has something to say',
        (notice, text) => {
            entry({ notice });

            expect(byPart('entry-datum')).toHaveTextContent(text);
            expect(screen.queryByText('Reachable')).toBeNull();
        },
    );

    it('hands the rename over in place', () => {
        const { onRenameCommit } = entry({ renaming: true });
        const field = screen.getByRole('textbox', { name: 'Name' });

        field.textContent = 'Team mirror';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(onRenameCommit).toHaveBeenCalledWith('Team mirror');
    });
});
