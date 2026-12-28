import type { ConflictSummary } from '@mandor/ipc';
import { MessagesProvider } from '@mandor/i18n';
import { IconButton, Menu, MenuContent, MenuTrigger, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ConflictMenuItem } from '../../../src/components/conflict/ConflictMenuItem.js';
import { selectActiveTabId } from '../../../src/selectors.js';
import { shellStore } from '../../../src/shell-store.js';

const ENTITY = { area: 'environment', id: 'qa', workspaceId: 'payments' } as const;

const CLASH: ConflictSummary = {
    at: '2026-10-07T10:00:00.000Z',
    entity: ENTITY,
    id: 'aaaaaaaaaaaaaaaa',
    name: 'QA',
    open: 1,
    place: {},
    sections: [],
    source: 'merge',
};

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

async function openMenu() {
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Menu>
                    <MenuTrigger>
                        <IconButton icon="more-horizontal" label="Opciones" />
                    </MenuTrigger>
                    <MenuContent>
                        <ConflictMenuItem entity={ENTITY} />
                    </MenuContent>
                </Menu>
            </TooltipProvider>
        </MessagesProvider>,
    );

    await act(() => {
        fireEvent.keyDown(screen.getByRole('button', { name: 'Opciones' }), { key: 'Enter' });

        return Promise.resolve();
    });
}

describe('the way to a clash from a menu (ConflictMenuItem)', () => {
    it('opens the conflicts page on the file of the entity', async () => {
        shellStore.getState().setConflicts([CLASH]);
        await openMenu();

        await act(() => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Resolver conflicto' }));

            return Promise.resolve();
        });

        expect(selectActiveTabId(shellStore.getState())).toBe('conflicts');
        expect(shellStore.getState().shownConflict).toBe(CLASH.id);
    });

    it('offers nothing while nothing clashes on it', async () => {
        await openMenu();

        expect(screen.queryByRole('menuitem')).toBeNull();
    });
});
