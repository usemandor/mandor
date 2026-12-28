import { MessagesProvider } from '@mandor/i18n';
import { RowActions, ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FiledCopyMark } from '../../../src/components/filed-tree/FiledCopyMark.js';
import { FiledDeleteDialog } from '../../../src/components/filed-tree/FiledDeleteDialog.js';
import { FiledPinMark } from '../../../src/components/filed-tree/FiledPinMark.js';
import { FiledRow } from '../../../src/components/filed-tree/FiledRow.js';
import { FiledRowMenu } from '../../../src/components/filed-tree/FiledRowMenu.js';
import { FiledRowName } from '../../../src/components/filed-tree/FiledRowName.js';
import { FiledTreeView } from '../../../src/components/filed-tree/FiledTreeView.js';
import { NewFiledButton } from '../../../src/components/filed-tree/NewFiledButton.js';
import type { FiledView } from '../../../src/filed-tree/filed-view.js';
import { useDoomed } from '../../../src/filed-tree/useDoomed.js';
import { useDrawnFiled } from '../../../src/filed-tree/useDrawnFiled.js';
import { useFiledDrag } from '../../../src/filed-tree/useFiledDrag.js';
import { useFiledKeys } from '../../../src/filed-tree/useFiledKeys.js';
import { useFiledLines } from '../../../src/filed-tree/useFiledLines.js';
import { useFollowedFiledLine } from '../../../src/filed-tree/useFollowedFiledLine.js';
import { useRevealedFiledLine } from '../../../src/filed-tree/useRevealedFiledLine.js';
import { pinsStore } from '../../../src/pins/pins-store.js';
import { shellStore } from '../../../src/shell-store.js';
import { fakeFiledTree, folder, page, type Page } from '../../support/fake-filed-tree.js';

const WORDS = { options: 'Options', rename: 'Rename', remove: 'Delete' };
const TREE = [page('intro', 'Intro'), folder('guides', 'Guides', [page('guides/setup', 'Setup')])];

function viewOf(tree: FiledView<Page>['tree']) {
    return {
        tree,
        part: 'note',
        lineOf: (_nodes: readonly Page[], resource: string | null) =>
            resource === 'mandor://o/events/doc/setup' ? 'guides/setup' : null,
        activate: vi.fn(),
        renamable: (node: Page) => node.path !== 'guides',
        rename: vi.fn(() => Promise.resolve()),
        cancelNaming: vi.fn(() => Promise.resolve()),
    } satisfies FiledView<Page>;
}

type Fixture = {
    view: ReturnType<typeof viewOf>;
    remove: (lines: readonly Page[]) => Promise<boolean>;
    refusal?: ((draft: string) => string | undefined) | undefined;
};

function Lines({ view, remove, refusal }: Fixture) {
    const lines = useFiledLines(view.tree, 'events');
    const doomed = useDoomed(view.tree);

    return (
        <>
            <FiledTreeView label="Notes" lines={lines} view={view} workspaceId="events">
                {lines.map((line) => (
                    <FiledRow key={line.id} line={line} view={view} workspaceId="events">
                        <FiledRowName
                            label="Name"
                            node={line.node}
                            refusal={refusal}
                            view={view}
                            workspaceId="events"
                        />
                        <FiledCopyMark copy={line.node.path === 'intro'} label="Copy" />
                        <FiledPinMark node={line.node} tree={view.tree} />
                        <RowActions>
                            <FiledRowMenu
                                node={line.node}
                                view={view}
                                words={WORDS}
                                workspaceId="events"
                            />
                        </RowActions>
                    </FiledRow>
                ))}
            </FiledTreeView>
            <FiledDeleteDialog
                doomed={doomed}
                question={{ title: 'Delete?', body: 'Gone', cancel: 'No', confirm: 'Yes' }}
                removal={{
                    remove,
                    thing: (node) => ({ area: 'doc', workspaceId: 'events', name: node.path }),
                }}
                tree={view.tree}
            />
        </>
    );
}

function mount(refusal?: (draft: string) => string | undefined) {
    const { store, tree } = fakeFiledTree(TREE);
    const view = viewOf(tree);
    const remove = vi.fn(() => Promise.resolve(true));

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <Lines refusal={refusal} remove={remove} view={view} />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return { remove, store, view };
}

function row(name: string): HTMLElement {
    return screen.getByRole('treeitem', { name: new RegExp(name, 'u') });
}

async function choose(line: string, item: string): Promise<void> {
    const button = within(row(line)).getByRole('button', { name: 'Options' });

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
    await act(() => Promise.resolve());
}

beforeEach(() => {
    shellStore.getState().reset();
    pinsStore.setState(pinsStore.getInitialState(), true);
    shellStore.setState({ activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('a filed tree in the lateral', () => {
    it('draws its lines with the marks of each and tells the feature of a press', () => {
        const { view } = mount();

        fireEvent.click(row('Intro'));

        expect(within(row('Intro')).getByRole('img', { name: 'Copy' })).toBeInTheDocument();
        expect(view.activate).toHaveBeenCalledWith('events', expect.anything(), expect.anything());
    });

    it('opens and takes the line of the tab in front, and the one a tab asks for', () => {
        const { store } = mount();

        act(() => {
            store.getState().fold('events', 'guides', true);
            shellStore.getState().setRevealing('mandor://o/events/doc/setup');
        });

        expect(row('Setup')).toHaveAttribute('aria-selected', 'true');

        act(() => {
            store.getState().setSelected([]);
            shellStore.getState().openTab(shellStore.getState().activeGroupId, {
                id: 'doc-1',
                kind: 'doc',
                resource: 'mandor://o/events/doc/setup',
            });
        });

        expect(row('Setup')).toHaveAttribute('aria-selected', 'true');
    });

    it('renames with F2 where the line can be renamed, and says why a name is refused', async () => {
        const { view } = mount((draft) => (draft === 'Intro' ? 'Taken' : undefined));

        fireEvent.keyDown(row('Intro'), { code: 'F2', key: 'F2' });

        const field = screen.getByRole('textbox', { name: 'Name' });

        fireEvent.keyDown(field, { key: 'Enter' });
        expect(screen.getByRole('tooltip')).toHaveTextContent('Taken');

        field.textContent = 'Start';
        fireEvent.input(field);
        fireEvent.keyDown(field, { key: 'Enter' });
        await act(() => Promise.resolve());

        expect(view.rename).toHaveBeenCalledWith('events', expect.anything(), 'Start');

        fireEvent.keyDown(row('Guides'), { code: 'F2', key: 'F2' });
        expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull();
    });

    it('takes back the naming with Escape', async () => {
        const { view } = mount();

        await choose('Intro', 'Rename');
        fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Escape' });
        await act(() => Promise.resolve());

        expect(view.cancelNaming).toHaveBeenCalled();
    });

    it('asks once before deleting, from the menu of the row', async () => {
        const { remove } = mount();

        await choose('Intro', 'Delete');
        fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
        await act(() => Promise.resolve());

        expect(remove).toHaveBeenCalledWith([expect.objectContaining({ path: 'intro' })]);
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
});

describe('the parts of a filed tree on their own', () => {
    function Parts({ view }: { view: FiledView<Page> }) {
        const drawn = useDrawnFiled(view.tree);

        useFiledKeys(view, 'events', { current: null });
        useFiledDrag(view.tree, null, {
            level: 1,
            mode: 'standard',
            node: drawn[0] ?? page('x', 'X'),
            workspaceId: 'events',
        });

        const followed = useFollowedFiledLine(view, 'events');
        const revealed = useRevealedFiledLine(view, 'events');

        return <output>{[drawn.length, followed, revealed].join(' ')}</output>;
    }

    it('answers the tree as drawn, with nothing followed or revealed', () => {
        const { tree } = fakeFiledTree(TREE);

        render(<Parts view={viewOf(tree)} />);

        expect(screen.getByRole('status')).toHaveTextContent('2');
    });

    it('makes something from the header while a workspace is open', () => {
        const make = vi.fn();

        render(
            <TooltipProvider>
                <NewFiledButton icon="add" label="New note" onMake={make} />
            </TooltipProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'New note' }));

        expect(make).toHaveBeenCalledWith('events');
    });
});
