import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceRow } from '../src/components/panel/WorkspaceRow.js';

const EVENTS = {
    id: 'events',
    kind: 'async' as const,
    name: 'Events',
    contents: null,
    modifiedAt: null,
};

function row(overrides: Partial<Parameters<typeof WorkspaceRow>[0]> = {}): ReactNode {
    const props = {
        workspace: EVENTS,
        active: false,
        renaming: false,
        onOpen: vi.fn(),
        onRenameRequest: vi.fn(),
        onRenameCommit: vi.fn(),
        onRenameCancel: vi.fn(),
        onDelete: vi.fn(),
        ...overrides,
    };

    return (
        <table>
            <tbody>
                <WorkspaceRow {...props} />
            </tbody>
        </table>
    );
}

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children} </TooltipProvider>
        </MessagesProvider>
    );
}

describe('one row of the workspace table', () => {
    /** The way into a workspace is a line of its menu, never its name. */
    it('shows the name as reading, not as a way in', () => {
        render(row(), { wrapper: Wrapper });

        expect(screen.getByRole('cell', { name: 'Events' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Events' })).toBeNull();
    });

    it('marks the open workspace after its name, in the same cell', () => {
        render(row({ active: true }), { wrapper: Wrapper });

        expect(screen.getByRole('row', { name: /Events/ })).toHaveAttribute('data-active', 'true');
        expect(screen.getByRole('cell', { name: /^Events\s*Open$/u })).toBeVisible();
    });

    /** A workspace is a thing to act on: its menu stands in sight at rest, not only on hover. */
    it('keeps its actions in sight', () => {
        render(row(), { wrapper: Wrapper });

        expect(byPart('table-row-actions')).toHaveAttribute('data-reveal', 'always');
    });

    /** A workspace no commit has touched yet says so with a dash, not with a date that guesses. */
    it('keeps its date column empty when nothing touched the workspace', () => {
        render(row(), { wrapper: Wrapper });

        expect(screen.getByText('—')).toBeVisible();
    });
});
