import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GrpcMethodPicker } from '../../src/components/picker/GrpcMethodPicker.js';
import { useGrpcContract } from '../../src/hooks/useGrpcContract.js';
import { grpcContractStore, type GrpcContractRead } from '../../src/lib/grpc-contract-store.js';
import { GrpcElsewhere, type GrpcPick } from '../../src/lib/grpc-pick.js';
import { CONTRACT, GET_ORDER } from '../support/contract.js';
import { Providers } from '../support/providers.js';

const ORDERS = { id: 'orders', name: 'Orders' };
const BLOCK: GrpcPick = { definition: 'orders', message: '', method: '' };

const ask = vi.fn<GrpcContractRead>();

/** The picker over the contract its block names, as an app mounts it. */
function Picker({ block, onChange }: { block: GrpcPick; onChange: (changes: object) => void }) {
    const contract = useGrpcContract({
        fromDefinition: block.definition !== undefined,
        holder: 'tab',
        place: block.definition ?? 'server',
        reader: () => ask,
        workspaceId: 'local',
    });

    return (
        <GrpcElsewhere value={new Set(['bidi'])}>
            <GrpcMethodPicker
                block={block}
                contract={contract}
                onChange={onChange}
                workspaceId="local"
            />
        </GrpcElsewhere>
    );
}

function draw(changes: Partial<GrpcPick> = {}, onChange = vi.fn()) {
    const block = { ...BLOCK, ...changes };
    const view = render(<Picker block={block} onChange={onChange} />, { wrapper: Providers });

    return { block, onChange, view };
}

/** Radix opens a menu on pointerdown; its filter takes the focus a frame later. */
async function openMenu(button: RegExp): Promise<void> {
    await act(async () => {
        fireEvent.pointerDown(screen.getByRole('button', { name: button }), {
            button: 0,
            ctrlKey: false,
        });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await Promise.resolve();
    });
}

async function openDefinitions(): Promise<void> {
    await act(async () => {
        fireEvent.keyDown(screen.getByRole('menuitem', { name: /^Definition:/ }), {
            key: 'ArrowRight',
        });
        await Promise.resolve();
    });
}

async function choose(name: string | RegExp): Promise<void> {
    await act(async () => {
        fireEvent.click(screen.getByRole('menuitem', { name }));
        await Promise.resolve();
    });
}

/** A field of the app is an editable line: it is written as typing writes it. */
function write(field: HTMLElement, value: string): void {
    field.textContent = value;
    fireEvent.input(field);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    grpcContractStore.setState({ facts: {}, held: {}, revision: 0 });
    vi.spyOn(bridge.grpc, 'definitions').mockResolvedValue(success([ORDERS]));
    ask.mockReset().mockResolvedValue(success(CONTRACT));
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the method of a call (GrpcMethodPicker)', () => {
    /** GrpcMethodMenu, GrpcMethodList, GrpcMethodLine: one line per method, with its kind. */
    it('lists the methods by service, and says which ones this app leaves to Realtime', async () => {
        draw();
        await openMenu(/Choose method/);

        expect(screen.getByText('shop.Orders')).toBeVisible();
        expect(screen.getByRole('menuitem', { name: /^Get/ })).toHaveTextContent('Unary');
        expect(screen.getByRole('menuitem', { name: /^Talk/ })).toHaveTextContent(
            'In Mandor Realtime',
        );
    });

    it('hands back the method chosen with the example of its message', async () => {
        const { onChange } = draw();

        await openMenu(/Choose method/);
        await choose(/^Get/);

        expect(onChange).toHaveBeenCalledWith({
            message: GET_ORDER.example,
            method: GET_ORDER.path,
        });
    });

    /** A contract of thousands of methods would take a second to draw whole. */
    it('draws the first hundred methods and says how many more typing finds', async () => {
        const methods = Array.from({ length: 140 }, (_, index) => ({
            ...GET_ORDER,
            name: `Get${String(index)}`,
            path: `shop.Orders/Get${String(index)}`,
        }));

        ask.mockResolvedValue(
            success({ ...CONTRACT, services: [{ comment: '', methods, name: 'shop.Orders' }] }),
        );
        draw();
        await openMenu(/Choose method/);

        expect(screen.getAllByRole('menuitem', { name: /^Get/ })).toHaveLength(100);
        expect(screen.getByText('More methods: 40. Type to find them')).toBeVisible();

        write(screen.getByRole('searchbox', { name: 'Search methods' }), 'Get139');

        expect(screen.getByRole('menuitem', { name: /^Get139/ })).toBeVisible();
        expect(screen.queryByText(/More methods/)).toBeNull();
    });

    it('narrows by what is typed and says when nothing matches', async () => {
        draw();
        await openMenu(/Choose method/);

        write(screen.getByRole('searchbox', { name: 'Search methods' }), 'zzz');

        expect(screen.getByText('No method matches')).toBeVisible();
    });

    /** GrpcMethodStatus: the method written stays, marked, and nothing is blocked. */
    it('keeps a method the contract lost and says so', async () => {
        draw({ method: 'shop.Orders/Gone' });

        await waitFor(() => {
            expect(screen.getByRole('button', { name: /Gone/ })).toHaveTextContent(
                'shop.Orders/Gone is not in this definition',
            );
        });
        await openMenu(/Gone/);

        expect(screen.getByRole('menu')).toHaveTextContent(
            'shop.Orders/Gone is not in this definition',
        );
    });

    it('asks a server for its services when the menu is opened, not before', async () => {
        draw({ definition: undefined });
        expect(ask).not.toHaveBeenCalled();
        await openMenu(/Choose method/);

        expect(ask).toHaveBeenCalledTimes(1);
    });
});

describe('where the contract comes from (GrpcDefinitionMenu)', () => {
    it('goes back to asking the server', async () => {
        const { onChange } = draw();

        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Server reflection');

        expect(onChange).toHaveBeenCalledWith({ definition: undefined });
    });

    /** GrpcDefinitionAdd */
    it('makes a definition of a folder and reads it at once', async () => {
        const add = vi
            .spyOn(bridge.grpc, 'addDefinition')
            .mockResolvedValue(success({ id: 'shop', name: 'Shop' }));
        const { onChange } = draw();

        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Add a folder');

        expect(add).toHaveBeenCalledWith({ from: 'folder', workspaceId: 'local' });
        expect(onChange).toHaveBeenCalledWith({ definition: 'shop' });
    });

    /** What was typed while the files were read is not undone by what lands after. */
    it('hands what lands late to the owner as it is by then', async () => {
        const added =
            Promise.withResolvers<Awaited<ReturnType<typeof bridge.grpc.addDefinition>>>();

        vi.spyOn(bridge.grpc, 'addDefinition').mockReturnValue(added.promise);
        const { view } = draw();
        const edited = { ...BLOCK, message: '{ "id": "7" }' };
        const later = vi.fn();

        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Add a folder');
        view.rerender(<Picker block={edited} onChange={later} />);
        await act(async () => {
            added.resolve(success({ id: 'shop', name: 'Shop' }));
            await added.promise;
            await Promise.resolve();
        });

        expect(later).toHaveBeenCalledWith({ definition: 'shop' });
    });

    /** GrpcDefinitionActions */
    it('reads the definition again from other files', async () => {
        const add = vi.spyOn(bridge.grpc, 'addDefinition').mockResolvedValue(success(null));

        draw();
        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Replace with files');

        expect(add).toHaveBeenCalledWith({
            from: 'files',
            replaceId: 'orders',
            workspaceId: 'local',
        });
    });

    it('offers to ask the server while the request reads no definition', async () => {
        draw({ definition: undefined });
        await openMenu(/Choose method/);
        await openDefinitions();

        expect(screen.getByRole('menuitem', { name: 'Ask the server' })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'Rename' })).toBeNull();
    });

    /** Nothing can be done with a definition that is gone, so no rule announces what follows. */
    it('ends with what can be added while the definition is no longer there', async () => {
        draw({ definition: 'gone' });
        await openMenu(/Choose method/);
        await openDefinitions();

        const last = screen.getByRole('menuitem', { name: 'Add a folder' });

        expect(last.nextElementSibling).toBeNull();
    });

    /** GrpcDefinitionName */
    it('renames the definition in a field beside the method', async () => {
        const rename = vi.spyOn(bridge.grpc, 'renameDefinition');

        draw();
        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Rename');

        const field = screen.getByRole('textbox', { name: 'Name of the definition' });

        write(field, ' Shop ');
        await act(async () => {
            fireEvent.keyDown(field, { key: 'Enter' });
            await Promise.resolve();
        });

        expect(rename).toHaveBeenCalledWith({ id: 'orders', name: 'Shop', workspaceId: 'local' });
        expect(screen.queryByRole('textbox')).toBeNull();
    });

    /** GrpcDefinitionDelete */
    it('asks before deleting the definition, then leaves the request without one', async () => {
        const remove = vi.spyOn(bridge.grpc, 'deleteDefinition');
        const { onChange } = draw();

        await openMenu(/Choose method/);
        await openDefinitions();
        await choose('Delete');
        expect(remove).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Delete definition' }));
            await Promise.resolve();
        });

        expect(remove).toHaveBeenCalledWith({ id: 'orders', workspaceId: 'local' });
        expect(onChange).toHaveBeenCalledWith({ definition: undefined });
    });
});
