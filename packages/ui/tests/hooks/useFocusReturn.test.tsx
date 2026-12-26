import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import {
    Button,
    Dialog,
    DialogBody,
    Menu,
    MenuContent,
    MenuItem,
    MenuTrigger,
    TooltipProvider,
} from '../../src/index.js';

/** A dialog no trigger of its own opens: a button does, and so does a line of a menu. */
function Opened() {
    const [open, setOpen] = useState(false);

    function show(): void {
        setOpen(true);
    }

    return (
        <TooltipProvider>
            <Button onClick={show}>Abrir</Button>
            <Menu>
                <MenuTrigger>
                    <Button>Opciones</Button>
                </MenuTrigger>
                <MenuContent>
                    <MenuItem onSelect={show}>Autenticación</MenuItem>
                </MenuContent>
            </Menu>
            <Dialog closeLabel="Cerrar" onOpenChange={setOpen} open={open} title="Ajustes">
                <DialogBody>
                    <Button onClick={show}>Dentro</Button>
                </DialogBody>
            </Dialog>
        </TooltipProvider>
    );
}

/** Closes the dialog once it holds the focus, the way a reader does. */
async function close(): Promise<void> {
    await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Dentro' })).toHaveFocus();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
}

describe('the focus a dialog gives back (useFocusReturn)', () => {
    it('returns to the control that opened it', async () => {
        render(<Opened />);

        screen.getByRole('button', { name: 'Abrir' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
        await close();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus();
        });
    });

    it('returns to the trigger of the menu whose line opened it, which is gone by then', async () => {
        render(<Opened />);

        fireEvent.pointerDown(screen.getByRole('button', { name: 'Opciones' }), {
            button: 0,
            ctrlKey: false,
            pointerType: 'mouse',
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Autenticación' }));
        await close();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Opciones' })).toHaveFocus();
        });
    });
});
