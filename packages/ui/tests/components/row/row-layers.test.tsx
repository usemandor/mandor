import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AlertFrame } from '../../../src/components/dialog/AlertFrame.js';
import { Dialog } from '../../../src/components/dialog/Dialog.js';
import { Popover } from '../../../src/components/popover/Popover.js';
import { PopoverPanel } from '../../../src/components/popover/PopoverPanel.js';
import { ListRow } from '../../../src/components/row/ListRow.js';
import { RowLabel } from '../../../src/components/row/RowLabel.js';
import { Checkbox } from '../../../src/components/toggle/Checkbox.js';
import { TooltipProvider } from '../../../src/components/tooltip/TooltipProvider.js';

/** A box to mark and a name, as the settings a row opens draw them. */
function Held() {
    return (
        <>
            <Checkbox checked label="Encendida" onCheckedChange={vi.fn()} />
            <RowLabel>planta/#</RowLabel>
        </>
    );
}

function InDialog() {
    return (
        <Dialog closeLabel="Cerrar" onOpenChange={vi.fn()} open title="Ajustes">
            <Held />
        </Dialog>
    );
}

function InAlert() {
    return (
        <AlertFrame onOpenChange={vi.fn()} open title="¿Borrar?">
            <Held />
        </AlertFrame>
    );
}

function InPopover() {
    return (
        <Popover onOpenChange={vi.fn()} open>
            <PopoverPanel label="Opciones">
                <Held />
            </PopoverPanel>
        </Popover>
    );
}

/** React hands a layer the context of whoever opened it, wherever its marks end up. */
describe.each([
    ['a dialog', 'dialog', InDialog],
    ['a question', 'alertdialog', InAlert],
    ['a panel', 'dialog', InPopover],
] as const)('%s a row opens', (_layer, role, Layer) => {
    it('is no part of the row: its boxes take the tab and its names carry no id of it', () => {
        render(
            <TooltipProvider>
                <ListRow onSelect={vi.fn()} selected={false}>
                    <Checkbox checked label="De la fila" onCheckedChange={vi.fn()} />
                    <RowLabel>Mosquitto</RowLabel>
                    <Layer />
                </ListRow>
            </TooltipProvider>,
        );

        const layer = within(screen.getByRole(role));

        expect(screen.getByLabelText('De la fila')).toHaveAttribute('tabindex', '-1');
        expect(layer.getByLabelText('Encendida')).not.toHaveAttribute('tabindex', '-1');
        expect(layer.getByText('planta/#')).not.toHaveAttribute('id');
    });
});
