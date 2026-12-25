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

        expect(lines()).toEqual(['Rename', 'Check connection', 'Empty', 'Remove from list']);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
    });

    it('offers the local origin only emptying, with nothing to part it from', () => {
        open(LOCAL);

        expect(lines()).toEqual(['Empty']);
        expect(screen.queryByRole('separator')).toBeNull();
    });
});
