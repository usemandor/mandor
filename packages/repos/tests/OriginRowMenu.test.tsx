import { MessagesProvider } from '@mandor/i18n';
import { createLocalOrigin, createOrigin } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { OriginRowMenu } from '../src/components/menu/OriginRowMenu.js';

const LOCAL = createLocalOrigin('Local');
const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function lines(): (string | null)[] {
    return screen.getAllByRole('menuitem').map((line) => line.textContent);
}

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

function open(origin = TEAM): void {
    render(
        <OriginRowMenu
            onCheck={vi.fn()}
            onEmpty={vi.fn()}
            onRemove={vi.fn()}
            onRename={vi.fn()}
            origin={origin}
        />,
        { wrapper: Wrapper },
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Origins actions' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
}

describe('the menu of one origin (OriginRowMenu)', () => {
    it('offers everything to a remote origin, and parts what takes things away', () => {
        open(TEAM);

        expect(lines()).toEqual([
            'View changes',
            'Rename',
            'Check connection',
            'Empty',
            'Remove from list',
        ]);
        expect(screen.getAllByRole('separator')).toHaveLength(2);
    });

    it('offers the local origin its history and emptying, parted', () => {
        open(LOCAL);

        expect(lines()).toEqual(['View changes', 'Empty']);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
    });

    it('opens the history of the origin of the row', () => {
        shellStore.getState().reset();
        open(TEAM);
        fireEvent.click(screen.getByRole('menuitem', { name: 'View changes' }));

        expect(shellStore.getState().changesOriginId).toBe('team');
    });
});
