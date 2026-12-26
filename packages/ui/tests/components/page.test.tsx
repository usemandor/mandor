import { WorkspaceIcon } from '@mandor/icons';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PageShape } from '../../src/components/page/page-shape.js';
import { byPart } from '../../src/testing/by-part.js';

import {
    EntryDatum,
    EntryIcon,
    EntryMenu,
    EntryName,
    EntryNarrowNote,
    EntryNote,
    EntryOpen,
    EntryRename,
    EntryText,
    Page,
    PageBar,
    PageCount,
    PageEntry,
    PageFilter,
    PageGrid,
    PageList,
    PageNoMatch,
    PageViewSwitch,
    TooltipProvider,
} from '../../src/index.js';

const SHAPES = { list: PageList, grid: PageGrid };
const LABELS: Record<PageShape, string> = { list: 'See as list', grid: 'See as grid' };

function Entry({ name, open, onOpen }: { name: string; open: boolean; onOpen: () => void }) {
    return (
        <PageEntry active={open} part="thing-row">
            <EntryIcon>
                <WorkspaceIcon />
            </EntryIcon>
            <EntryText>
                <EntryName>{name}</EntryName>
                <EntryNote yields>Three things</EntryNote>
                <EntryNarrowNote>Not answering</EntryNarrowNote>
            </EntryText>
            <EntryDatum column="date">Today</EntryDatum>
            <EntryOpen onOpen={onOpen} open={open} openedLabel="Opened" openLabel="Open" />
            <EntryMenu>
                <button type="button">More</button>
            </EntryMenu>
        </PageEntry>
    );
}

function Things({ onOpen }: { onOpen: () => void }) {
    const [shape, setShape] = useState<PageShape>('list');
    const [query, setQuery] = useState('');
    const Entries = SHAPES[shape];

    return (
        <Page aria-labelledby="things">
            <h1 id="things">Things</h1>
            <PageBar>
                <PageFilter label="Filter" onValueChange={setQuery} value={query} />
                <PageViewSwitch labels={LABELS} onShapeChange={setShape} shape={shape} />
            </PageBar>
            <Entries>
                <Entry name="Alpha" onOpen={onOpen} open />
                <Entry name="Beta" onOpen={onOpen} open={false} />
            </Entries>
            <PageCount>{`2 things ${query}`}</PageCount>
        </Page>
    );
}

describe('the entries of a page', () => {
    it('names each entry by its name, and offers the way in only to the ones not open', () => {
        const onOpen = vi.fn();

        render(<Things onOpen={onOpen} />, { wrapper: TooltipProvider });

        const open = screen.getByRole('listitem', { name: 'Alpha' });
        const closed = screen.getByRole('listitem', { name: 'Beta' });

        expect(within(open).queryByRole('button', { name: 'Open' })).toBeNull();
        expect(open).toHaveTextContent('Opened');
        expect(open).toHaveAttribute('data-active', 'true');
        expect(closed).toHaveAttribute('data-part', 'thing-row');

        fireEvent.click(within(closed).getByRole('button', { name: 'Open' }));

        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(within(closed).getByRole('button', { name: 'Open' })).toHaveAccessibleDescription(
            'Beta',
        );
    });

    it.each(['Alpha', 'Three things'])(
        'says «%s» whole under the pointer once its line cuts it',
        async (text) => {
            render(
                <TooltipProvider delayDuration={0}>
                    <Things onOpen={vi.fn()} />
                </TooltipProvider>,
            );

            const [line] = screen.getAllByText(text);

            if (line === undefined) {
                throw new Error(`no line says ${text}`);
            }

            fireEvent.pointerMove(line);
            expect(screen.queryByRole('tooltip')).toBeNull();
            fireEvent.pointerLeave(line);

            // jsdom lays nothing out: the width of a text that does not fit is written by hand.
            vi.spyOn(line, 'scrollWidth', 'get').mockReturnValue(200);
            fireEvent.pointerMove(line);

            await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent(text);
        },
    );

    it('changes shape from one button that shows only the other one', () => {
        render(<Things onOpen={vi.fn()} />, { wrapper: TooltipProvider });

        expect(byPart('page-list')).toBeVisible();

        const toGrid = screen.getByRole('button', { name: 'See as grid' });

        act(() => {
            toGrid.focus();
        });
        fireEvent.click(toGrid);

        expect(byPart('page-grid')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'See as grid' })).toBeNull();
        expect(screen.getByRole('button', { name: 'See as list' })).toHaveFocus();
        expect(screen.getByRole('listitem', { name: 'Beta' })).toHaveTextContent('Three things');
    });

    it('says what a narrow row has no column for, and says it in no card', () => {
        render(<Things onOpen={vi.fn()} />, { wrapper: TooltipProvider });

        expect(screen.getAllByText('Not answering')).toHaveLength(2);

        fireEvent.click(screen.getByRole('button', { name: 'See as grid' }));

        expect(screen.queryByText('Not answering')).toBeNull();
        expect(screen.getAllByText('Three things')).toHaveLength(2);
    });

    it('announces the count', () => {
        render(<Things onOpen={vi.fn()} />, { wrapper: TooltipProvider });

        expect(screen.getByRole('status')).toHaveTextContent('2 things');
    });
});

describe('the name of an entry being rewritten', () => {
    it('hands over what was typed', () => {
        const onCommit = vi.fn(() => true);

        render(<EntryRename label="Name" onCancel={vi.fn()} onCommit={onCommit} value="Alpha" />);

        const field = screen.getByRole('textbox', { name: 'Name' });

        field.textContent = 'Gamma';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(onCommit).toHaveBeenCalledWith('Gamma');
    });
});

describe('the filter of a page', () => {
    it('is emptied by Escape, and keeps what was typed for any other key', () => {
        const onValueChange = vi.fn();
        const filter = (value: string) => (
            <PageFilter label="Filter" onValueChange={onValueChange} value={value} />
        );
        const { rerender } = render(filter('al'));
        const field = screen.getByRole('searchbox', { name: 'Filter' });

        fireEvent.focus(field);
        fireEvent.keyDown(field, { key: 'a' });

        expect(onValueChange).not.toHaveBeenCalled();

        fireEvent.keyDown(field, { key: 'Escape' });

        expect(onValueChange).toHaveBeenCalledWith('');

        rerender(filter(''));

        expect(field).toHaveTextContent('');
    });
});

describe('a page the filter leaves empty', () => {
    it('says so and offers the way back', () => {
        const onClear = vi.fn();

        render(
            <PageNoMatch
                clearLabel="Clear the filter"
                message="Nothing matches"
                onClear={onClear}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Clear the filter' }));

        expect(screen.getByRole('status')).toHaveTextContent('Nothing matches');
        expect(onClear).toHaveBeenCalledTimes(1);
    });
});
