import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AlertDialog } from 'radix-ui';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from '../../../src/components/button/Button.js';
import { AlertFrame } from '../../../src/components/dialog/AlertFrame.js';
import { Menu } from '../../../src/components/menu/Menu.js';
import { MenuContent } from '../../../src/components/menu/MenuContent.js';
import { MenuItem } from '../../../src/components/menu/MenuItem.js';
import { MenuTrigger } from '../../../src/components/menu/MenuTrigger.js';
import { byPart } from '../../../src/testing/by-part.js';
import { fadesOut } from '../../support/fades-out.js';

function draw(onOpenChange: (open: boolean) => void): void {
    render(
        <AlertFrame onOpenChange={onOpenChange} open title="¿Borrar «Login»?">
            <AlertDialog.Description>No se puede deshacer.</AlertDialog.Description>
            <AlertDialog.Cancel>Cancelar</AlertDialog.Cancel>
        </AlertFrame>,
    );
}

/** The way the dialogs of the window open it: a state in the parent and no trigger inside. */
function Asker() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                onClick={() => {
                    setOpen(true);
                }}
                type="button"
            >
                Borrar
            </button>
            <AlertFrame onOpenChange={setOpen} open={open} title="¿Borrar «Login»?">
                <AlertDialog.Description>No se puede deshacer.</AlertDialog.Description>
                <AlertDialog.Cancel>Cancelar</AlertDialog.Cancel>
            </AlertFrame>
        </>
    );
}

/** The way a row asks: from a line of its menu, which is gone by the time it is answered. */
function MenuAsker() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Menu>
                <MenuTrigger>
                    <Button>Opciones</Button>
                </MenuTrigger>
                <MenuContent>
                    <MenuItem
                        onSelect={() => {
                            setOpen(true);
                        }}
                    >
                        Borrar
                    </MenuItem>
                </MenuContent>
            </Menu>
            <AlertFrame onOpenChange={setOpen} open={open} title="¿Borrar «Login»?">
                <AlertDialog.Description>No se puede deshacer.</AlertDialog.Description>
                <AlertDialog.Cancel>Cancelar</AlertDialog.Cancel>
            </AlertFrame>
        </>
    );
}

/** A question whose words go with what it was about, as they do in the window once it is answered. */
function About({ name }: { name: string | null }) {
    return (
        <AlertFrame onOpenChange={vi.fn()} open={name !== null} title={`¿Borrar «${name ?? ''}»?`}>
            <AlertDialog.Description>{name ?? ''}</AlertDialog.Description>
        </AlertFrame>
    );
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the frame of a dialog that asks (AlertFrame)', () => {
    it('names the question and holds what the dialog puts inside it', () => {
        draw(vi.fn());

        expect(
            screen.getByRole('alertdialog', {
                description: 'No se puede deshacer.',
                name: '¿Borrar «Login»?',
            }),
        ).toHaveAttribute('data-part', 'dialog');
    });

    it('is left only by an answer, never by a click outside', () => {
        const onOpenChange = vi.fn();

        draw(onOpenChange);
        fireEvent.pointerDown(byPart('dialog-scrim'));

        expect(onOpenChange).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    /** No trigger opens it, so the answer has to remember who asked: the keyboard goes on from there. */
    it('gives the focus back to what had it when the question opened', async () => {
        render(<Asker />);

        const opener = screen.getByRole('button', { name: 'Borrar' });

        opener.focus();
        fireEvent.click(opener);
        fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

        await waitFor(() => {
            expect(opener).toHaveFocus();
        });
    });

    it('gives it back to the button of the menu whose line asked', async () => {
        render(<MenuAsker />);

        const options = screen.getByRole('button', { name: 'Opciones' });

        fireEvent.pointerDown(options, { button: 0, ctrlKey: false, pointerType: 'mouse' });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Borrar' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

        await waitFor(() => {
            expect(options).toHaveFocus();
        });
    });

    it('keeps its words while it fades out, and has the new ones the next time it asks', () => {
        fadesOut("[data-part='dialog'], [data-part='dialog-scrim']");

        const { rerender } = render(<About name="Login" />);

        rerender(<About name={null} />);

        expect(byPart('dialog')).toHaveAttribute('data-state', 'closed');
        expect(byPart('dialog')).toHaveTextContent('¿Borrar «Login»?Login');

        rerender(<About name="Pagos" />);

        expect(byPart('dialog')).toHaveTextContent('¿Borrar «Pagos»?Pagos');
    });
});
