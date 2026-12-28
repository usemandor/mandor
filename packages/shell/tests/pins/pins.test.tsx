import { MessagesProvider } from '@mandor/i18n';
import { windowBridge } from '@mandor/ipc/testing';
import { Menu, MenuContent, MenuTrigger, ToastProvider, TooltipProvider, Button } from '@mandor/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../src/bridge.js';
import { PinMark } from '../../src/components/pins/PinMark.js';
import { PinMenuItem } from '../../src/components/pins/PinMenuItem.js';
import { WorkspacePins } from '../../src/components/pins/WorkspacePins.js';
import { usePinnedKeys } from '../../src/hooks/usePinnedKeys.js';
import { reloadPins } from '../../src/pins/load-pins.js';
import { pinsStore } from '../../src/pins/pins-store.js';
import { writePin } from '../../src/pins/write-pin.js';
import { shellStore } from '../../src/shell-store.js';

const REFUSED = { ok: false, error: { code: 'fs-write', message: 'no' } } as const;

function Pinned() {
    return <output aria-label="fijados">{usePinnedKeys('docs').join(' ')}</output>;
}

/** The lateral as far as pins go: what reads them and one row with its menu. */
function Lateral() {
    return (
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Cerrar', label: 'Aviso', region: 'Avisos' }}>
                    <WorkspacePins />
                    <Pinned />
                    <PinMark area="docs" pinKey="a.md" />
                    <Menu>
                        <MenuTrigger>
                            <Button>Fila</Button>
                        </MenuTrigger>
                        <MenuContent>
                            <PinMenuItem area="docs" name="Notas" pinKey="a.md" workspaceId="ws" />
                        </MenuContent>
                    </Menu>
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** Runs it and lets what it left waiting answer. */
async function settled(run: () => void): Promise<void> {
    await act(async () => {
        run();
        await Promise.resolve();
    });
}

async function mount(pinned: string[] = []): Promise<void> {
    vi.spyOn(bridge.pins, 'load').mockResolvedValue({
        ok: true,
        value: { collections: [], docs: pinned, models: [] },
    });
    shellStore.getState().setActiveWorkspace('ws');

    await settled(() => {
        render(<Lateral />);
    });
}

/** The person goes to another workspace, and what that one reads lands. */
async function leave(): Promise<void> {
    await settled(() => {
        shellStore.getState().setActiveWorkspace('other');
    });
}

async function choose(name: string): Promise<void> {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Fila' }), {
        button: 0,
        ctrlKey: false,
    });

    await settled(() => {
        fireEvent.click(screen.getByRole('menuitem', { name }));
    });
}

function shown(): string | null {
    return screen.getByRole('status', { hidden: true, name: 'fijados' }).textContent;
}

describe('the pins of the window', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        pinsStore.setState(pinsStore.getInitialState(), true);
    });

    it('reads those of the open workspace and marks what is pinned', async () => {
        await mount(['a.md']);

        expect(shown()).toBe('a.md');
        expect(screen.getByRole('img', { name: 'Fijado' })).toBeInTheDocument();
    });

    it('pins in the same gesture, before the disk answers', async () => {
        const gate = Promise.withResolvers<{ ok: true; value: Record<string, never> }>();
        const set = vi.spyOn(bridge.pins, 'set').mockReturnValue(gate.promise);

        await mount();
        await choose('Fijar');

        expect(screen.getByRole('img', { name: 'Fijado' })).toBeInTheDocument();
        expect(set).toHaveBeenCalledWith({
            workspaceId: 'ws',
            area: 'docs',
            key: 'a.md',
            pinned: true,
        });

        await settled(() => {
            gate.resolve({ ok: true, value: {} });
        });

        expect(shown()).toBe('a.md');
        expect(pinsStore.getState().pending).toEqual([]);
    });

    it('lets go of what is pinned', async () => {
        await mount(['a.md']);
        await choose('Dejar de fijar');

        expect(screen.queryByRole('img', { name: 'Fijado' })).toBeNull();
    });

    it('goes back and says which one when the disk refuses', async () => {
        vi.spyOn(bridge.pins, 'set').mockResolvedValue(REFUSED);

        await mount();
        await choose('Fijar');

        expect(screen.queryByRole('img', { name: 'Fijado' })).toBeNull();
        expect(screen.getAllByText('Notas').length).toBeGreaterThan(0);
    });

    it('reads again when the trees changed on disk without the window', async () => {
        await mount(['a.md']);
        vi.spyOn(bridge.pins, 'load').mockResolvedValue({
            ok: true,
            value: { collections: [], docs: [], models: [] },
        });

        await settled(() => {
            windowBridge().emitRepoChanged({
                changes: [{ area: 'doc', workspaceId: 'ws', name: 'a.md' }],
            });
        });

        expect(shown()).toBe('');
    });

    it('says when they cannot be read', async () => {
        vi.spyOn(bridge.pins, 'load').mockResolvedValue({
            ok: false,
            error: { code: 'fs-read', message: 'no' },
        });
        shellStore.getState().setActiveWorkspace('ws');

        await settled(() => {
            render(<Lateral />);
        });

        expect(
            screen.getAllByText('Mandor no pudo leer el archivo solicitado.').length,
        ).toBeGreaterThan(0);
    });

    it('draws nothing of the workspace left while the next one is read', async () => {
        await mount(['a.md']);
        vi.spyOn(bridge.pins, 'load').mockReturnValue(Promise.withResolvers<never>().promise);
        await leave();

        expect(shown()).toBe('');
    });

    /** The workspace that is open when the disk answers may not be the one that was asked. */
    it('keeps a late write out of another workspace', async () => {
        const gate = Promise.withResolvers<{ ok: true; value: Record<string, never> }>();

        vi.spyOn(bridge.pins, 'set').mockReturnValue(gate.promise);
        await mount();

        act(() => {
            writePin({ workspaceId: 'ws', area: 'docs', key: 'b.md', pinned: true }, vi.fn());
        });

        await leave();
        await settled(() => {
            gate.resolve({ ok: true, value: {} });
        });

        expect(pinsStore.getState().drawn.docs).toEqual([]);
    });

    it('never brings back a workspace left, for a reload asked late', async () => {
        await mount();
        await leave();
        await act(async () => {
            await reloadPins('ws');
        });

        expect(pinsStore.getState().workspaceId).toBe('other');
    });

    it('lands nothing of a read that failed', async () => {
        await mount(['a.md']);
        vi.spyOn(bridge.pins, 'load').mockResolvedValue({
            ok: false,
            error: { code: 'fs-read', message: 'no' },
        });

        await act(async () => {
            await reloadPins('ws');
        });

        expect(shown()).toBe('a.md');
    });
});
