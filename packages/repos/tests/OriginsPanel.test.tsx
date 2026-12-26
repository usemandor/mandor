import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { createLocalOrigin, createOrigin } from '@mandor/schema';
import { bridge, pageViewStore, setPageShape, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OriginsPanel } from '../src/components/panel/OriginsPanel.js';

const fakeBridge = bridge as FakeBridge;
const LOCAL = createLocalOrigin('Local');
const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** The inputs are contenteditable: typing is setting the text and letting the input event fly. */
function type(name: string, value: string): void {
    const box = screen.getByRole('textbox', { name });

    box.textContent = value;
    fireEvent.input(box);
}

function rowMenuOf(name: string): void {
    const row = screen.getByRole('listitem', { name });

    fireEvent.pointerDown(within(row).getByRole('button', { name: 'Origins actions' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });
}

function search(value: string): void {
    const field = screen.getByRole('searchbox', { name: 'Filter' });

    field.textContent = value;
    fireEvent.input(field);
}

function entryNames(): (string | null)[] {
    return screen
        .getAllByRole('listitem')
        .map((entry) => entry.querySelector('[data-part="entry-name"]')?.textContent ?? null);
}

/** The panel lists and checks as it opens; the flush lets those answers land inside act. */
async function panel(onSwitch = vi.fn()): Promise<void> {
    render(<OriginsPanel onSwitch={onSwitch} />, { wrapper: Wrapper });
    await act(() => Promise.resolve());
}

beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(fakeBridge.origin, 'list').mockResolvedValue(success([LOCAL, TEAM]));
    shellStore.getState().reset();
    shellStore.getState().setOrigins([LOCAL, TEAM]);
    await act(() => shellStore.getState().loadSession(LOCAL.id));
});

describe('the origins panel', () => {
    it('lists every origin, the local one first, and counts them', async () => {
        await panel();

        expect(entryNames()).toEqual(['Local', 'Team']);
        expect(screen.getByText('2 origins')).toHaveAttribute('role', 'status');
    });

    it('narrows by name or address, says how many are left and offers the way back', async () => {
        await panel();
        search('TEAM/API');

        expect(entryNames()).toEqual(['Team']);
        expect(screen.getByText('1 of 2 origins')).toBeVisible();

        search('nothing like it');

        expect(screen.getByText('No origins match the filter')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Clear the filter' }));

        expect(entryNames()).toEqual(['Local', 'Team']);
    });

    it('narrows by state to the ones that do not answer', async () => {
        vi.spyOn(fakeBridge.origin, 'check').mockResolvedValue(
            success({ id: 'team', reachable: false }),
        );

        await panel();
        fireEvent.pointerDown(screen.getByRole('combobox', { name: 'State' }), {
            button: 0,
            ctrlKey: false,
            pointerType: 'mouse',
        });
        await act(() => {
            fireEvent.click(screen.getByRole('option', { name: 'No response' }));

            return Promise.resolve();
        });

        expect(entryNames()).toEqual(['Team']);
    });

    it('shows the same origins as cards, and remembers it', async () => {
        await panel();
        fireEvent.click(screen.getByRole('button', { name: 'Show as grid' }));

        expect(byPart('page-grid')).toBeVisible();
        expect(entryNames()).toEqual(['Local', 'Team']);
        expect(pageViewStore.getState().shapes.origins).toBe('grid');

        act(() => {
            setPageShape('origins', 'list');
        });
    });

    it('checks every remote origin when the tab opens, and paints the answer', async () => {
        const check = vi.spyOn(fakeBridge.origin, 'check');

        await panel();

        await vi.waitFor(() => {
            expect(check).toHaveBeenCalledWith({ id: 'team', attended: false });
            expect(screen.getByText('Reachable')).toBeVisible();
        });
    });

    /** Opening the page asks nobody to sign in; whoever checks an origin is there to do it. */
    it('says someone asked when the check comes from the menu of the row', async () => {
        const check = vi.spyOn(fakeBridge.origin, 'check');

        await panel();
        rowMenuOf('Team');
        await act(() => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Check connection' }));

            return Promise.resolve();
        });

        expect(check).toHaveBeenLastCalledWith({ id: 'team', attended: true });
    });

    it('paints the origins that do not answer as such', async () => {
        vi.spyOn(fakeBridge.origin, 'check').mockResolvedValue(
            success({ id: 'team', reachable: false }),
        );

        await panel();

        await vi.waitFor(() => {
            // Twice in the row: the column of the state and the line a narrow panel shows instead.
            expect(screen.getAllByText('No response')).toHaveLength(2);
        });
    });

    /** A check that the channel itself failed is an origin nobody reached, never one still asked. */
    it('paints as not answering an origin whose check failed, telling only who asked', async () => {
        vi.spyOn(fakeBridge.origin, 'check').mockResolvedValue(failure('unknown', 'boom'));

        await panel();

        await vi.waitFor(() => {
            expect(screen.getAllByText('No response')).toHaveLength(2);
        });
        expect(screen.queryByText('Mandor could not complete the operation.')).toBeNull();

        rowMenuOf('Team');
        await act(() => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Check connection' }));

            return Promise.resolve();
        });

        expect(screen.getByText('Mandor could not complete the operation.')).toBeVisible();
    });

    it('renames a remote origin in place', async () => {
        const rename = vi.spyOn(fakeBridge.origin, 'rename');

        await panel();
        rowMenuOf('Team');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
        type('Name', 'Mirror');
        await act(() => {
            fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: 'Enter' });

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(rename).toHaveBeenCalledWith({ id: 'team', name: 'Mirror' });
        });
    });

    it('removes a remote origin, and returns to local when it was the one in use', async () => {
        const remove = vi.spyOn(fakeBridge.origin, 'remove');
        const onSwitch = vi.fn((id: string) => {
            shellStore.setState({ activeOriginId: id });

            return Promise.resolve();
        });

        shellStore.setState({ activeOriginId: 'team' });
        await panel(onSwitch);
        rowMenuOf('Team');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from list' }));

        const dialog = await screen.findByRole('alertdialog', { name: 'Remove Team?' });
        const confirm = within(dialog).getByRole('button', { name: 'Remove Team' });
        const box = within(dialog).getByRole('textbox', { name: 'Team' });

        box.textContent = 'Team';
        fireEvent.input(box);
        await act(() => {
            fireEvent.click(confirm);

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(remove).toHaveBeenCalledWith({ id: 'team' });
        });
        expect(onSwitch).toHaveBeenCalledWith('local');
    });

    it('adds the origin from the dialog and reads the list again', async () => {
        const added = vi.spyOn(fakeBridge.origin, 'add');
        const listed = vi.spyOn(fakeBridge.origin, 'list');

        await panel();
        fireEvent.click(screen.getByRole('button', { name: 'Add origins' }));
        type('Name', 'Mirror');
        type('Address', 'https://github.com/team/mirror.git');
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Add' }));

            return Promise.resolve();
        });
        await vi.waitFor(() => {
            expect(added).toHaveBeenCalledWith({
                name: 'Mirror',
                url: 'https://github.com/team/mirror.git',
            });
            expect(listed).toHaveBeenCalled();
        });
    });

    it('opens another origin from its button, through the order of the app', async () => {
        const onSwitch = vi.fn();

        await panel(onSwitch);

        expect(screen.getByRole('listitem', { name: 'Local' })).toHaveTextContent('Opened');

        fireEvent.click(screen.getByRole('button', { name: 'Open' }));

        expect(onSwitch).toHaveBeenCalledWith('team');
    });

    it('empties an origin only after its name is typed by hand', async () => {
        const emptied = vi.spyOn(fakeBridge.origin, 'empty');

        await panel();
        rowMenuOf('Team');
        fireEvent.click(screen.getByRole('menuitem', { name: 'Empty' }));

        const dialog = await screen.findByRole('alertdialog');
        const confirm = within(dialog).getByRole('button', { name: 'Empty Team' });

        expect(confirm).toBeDisabled();

        const box = within(dialog).getByRole('textbox', { name: 'Team' });

        box.textContent = 'Team';
        fireEvent.input(box);
        await act(() => {
            fireEvent.click(confirm);

            return Promise.resolve();
        });

        await vi.waitFor(() => {
            expect(emptied).toHaveBeenCalledWith({ id: 'team' });
        });
    });
});

describe('the origins panel of a tab that another one covered', () => {
    it('asks no origin again and keeps what the filter said', async () => {
        const check = vi.spyOn(fakeBridge.origin, 'check');
        const tab = tabOfTest();
        const open = async () => {
            const view = render(
                <tab.Tab>
                    <OriginsPanel onSwitch={vi.fn()} />
                </tab.Tab>,
                { wrapper: Wrapper },
            );

            await act(() => Promise.resolve());

            return view;
        };

        const first = await open();

        search('TEAM/API');
        tab.away(first.unmount);
        await open();

        expect(check).toHaveBeenCalledOnce();
        expect(entryNames()).toEqual(['Team']);
    });
});
