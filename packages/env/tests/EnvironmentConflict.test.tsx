import type { ConflictSummary } from '@mandor/ipc';
import { MessagesProvider } from '@mandor/i18n';
import { shellStore } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentConflict } from '../src/components/dialog/EnvironmentConflict.js';

const ENTITY = { area: 'environment', workspaceId: 'payments', id: 'qa' } as const;
const CLASH: ConflictSummary = {
    at: '2026-10-07T10:00:00.000Z',
    entity: ENTITY,
    id: 'aaaaaaaaaaaaaaaa',
    name: 'QA',
    open: 1,
    place: {},
    sections: ['variables'],
    source: 'merge',
};

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

function draw(onResolve = vi.fn()) {
    const onRow = vi.fn();

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <div onClick={onRow}>
                    <EnvironmentConflict entity={ENTITY} onResolve={onResolve} />
                </div>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return { onResolve, onRow };
}

describe('the mark of an environment in conflict', () => {
    it('takes to its clash without selecting the row under it', () => {
        shellStore.getState().setConflicts([CLASH]);
        const { onResolve, onRow } = draw();

        fireEvent.click(screen.getByRole('button', { name: 'Has a conflict' }));

        expect(onResolve).toHaveBeenCalledWith(CLASH.id);
        expect(onRow).not.toHaveBeenCalled();
    });

    it('is not there while nothing clashes on it', () => {
        draw();

        expect(screen.queryByRole('button')).toBeNull();
    });
});
