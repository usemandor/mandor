import { MessagesProvider, type Language } from '@mandor/i18n';
import { PageList, TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceEntry } from '../src/components/panel/WorkspaceEntry.js';

type EntryProps = Parameters<typeof WorkspaceEntry>[0];

const EVENTS = {
    id: 'events',
    kind: 'async' as const,
    name: 'Events',
    contents: null,
    modifiedAt: null,
};

function show(overrides: Partial<EntryProps> = {}, language: Language = 'en'): EntryProps {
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

    render(
        <MessagesProvider preferences={{ language }}>
            <TooltipProvider>
                <PageList>
                    <WorkspaceEntry {...props} />
                </PageList>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return props;
}

function holding(connections: number, collections: number, environments: number, docs: number) {
    return { ...EVENTS, contents: { connections, collections, environments, docs, models: 0 } };
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0));
});

afterEach(() => {
    vi.useRealTimers();
});

describe('one workspace of the page', () => {
    it('goes by its name and leads into it from its button', () => {
        const { onOpen } = show();

        expect(screen.getByRole('listitem', { name: 'Events' })).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Open' }));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it('says it is the open one instead of offering the way in', () => {
        show({ active: true });

        expect(byPart('entry-open')).toHaveTextContent('Opened');
        expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
        expect(screen.getByRole('listitem', { name: 'Events' })).toHaveAttribute(
            'data-active',
            'true',
        );
    });

    it('writes a new name in place of the old one', () => {
        const { onRenameCommit } = show({ renaming: true });
        const field = screen.getByRole('textbox', { name: 'Workspace name' });

        field.textContent = 'Orders';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(onRenameCommit).toHaveBeenCalledWith('Orders');
    });
});

describe('what a workspace holds, under its name', () => {
    it.each([
        ['en', holding(2, 4, 3, 6), '2 connections, 4 collections, 3 environments, and 6 docs'],
        ['es', holding(0, 4, 3, 6), '4 colecciones, 3 entornos y 6 docs'],
        ['en', holding(0, 1, 0, 0), '1 collection'],
        ['es', holding(1, 0, 1, 0), '1 conexión y 1 entorno'],
        ['en', holding(0, 0, 0, 0), 'Empty'],
        ['es', holding(0, 0, 0, 0), 'Vacío'],
    ] as const)('says it in %s as the language lists it', (language, workspace, line) => {
        show({ workspace }, language);

        expect(byPart('entry-note')).toHaveTextContent(line);
    });

    it('says nothing of a workspace that could not be counted', () => {
        show();

        expect(document.querySelector('[data-part="entry-note"]')).toBeNull();
    });
});

describe('when a workspace last changed', () => {
    it.each([
        [new Date(2026, 11, 24, 10, 42), 'Modified today, 10:42 AM'],
        [new Date(2026, 11, 3, 10, 42), 'Modified Dec 3'],
        [new Date(2025, 7, 12, 10, 42), 'Modified Aug 12, 2025'],
    ])('reads %s by how long ago it was', (when, said) => {
        show({ workspace: { ...EVENTS, modifiedAt: when.toISOString() } });

        expect(byPart('entry-datum')).toHaveTextContent(said);
    });

    it('keeps its place empty when nothing touched the workspace', () => {
        show();

        expect(byPart('entry-datum')).toBeEmptyDOMElement();
    });
});
