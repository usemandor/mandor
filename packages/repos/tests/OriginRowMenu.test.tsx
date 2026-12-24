import { MessagesProvider } from '@mandor/i18n';
import { createLocalOrigin, createOrigin } from '@mandor/schema';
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

function open(origin = TEAM, active = false, onOpen = vi.fn()): void {
    render(
        <OriginRowMenu
            active={active}
            onCheck={vi.fn()}
            onEmpty={vi.fn()}
            onOpen={onOpen}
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

describe('the menu of one origin row (OriginRowMenu)', () => {
    it('offers everything to a remote origin: rename, check, empty, remove', () => {
        open(TEAM);

        expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Check connection' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Empty' })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Remove from list' })).toBeVisible();
    });

    it('offers the local origin no rename, no check and no removal', () => {
        open(LOCAL);

        expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Check connection' })).toBeNull();
        expect(screen.queryByRole('menuitem', { name: 'Remove from list' })).toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Empty' })).toBeVisible();
    });
});

describe('the way into an origin from its row', () => {
    it('leads the menu of one that is not open, apart from what takes things away', () => {
        const onOpen = vi.fn();

        open(TEAM, false, onOpen);

        expect(lines()).toEqual([
            'Open',
            'Rename',
            'Check connection',
            'Empty',
            'Remove from list',
        ]);
        expect(screen.getAllByRole('separator')).toHaveLength(1);

        fireEvent.click(screen.getByRole('menuitem', { name: 'Open' }));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it('is not offered on the open one', () => {
        open(TEAM, true);

        expect(lines()).toEqual(['Rename', 'Check connection', 'Empty', 'Remove from list']);
    });

    it('parts nothing where the open local origin has only emptying', () => {
        open(LOCAL, true);

        expect(lines()).toEqual(['Empty']);
        expect(screen.queryByRole('separator')).toBeNull();
    });
});
