import { Dialog, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VariableInput } from '../src/components/field/VariableInput.js';
import { KeyValueTable } from '../src/components/key-value/KeyValueTable.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { ENVIRONMENT, tokenOf, Wrapper } from './support/variable-field.js';

const HELD = '{{baseUrl}}';
const WRITTEN = '{{baseUrl}}/a';

function Screen() {
    const [lines, setLines] = useState<KeyValueLine[]>([
        { disabled: false, id: '0', name: 'next', value: HELD },
    ]);

    return (
        <TooltipProvider>
            <VariableInput
                environment={ENVIRONMENT}
                label="URL"
                onChange={() => undefined}
                onVariablesChange={() => undefined}
                path={{ onValueChange: () => undefined, rows: [] }}
                value="a/:id"
            />
            <KeyValueTable
                columns={{ description: false, value: true }}
                environment={ENVIRONMENT}
                lines={lines}
                onColumnsChange={() => undefined}
                onLinesChange={(next) => {
                    setLines([...next]);
                }}
                onVariablesChange={() => undefined}
                title="Params"
                typed={false}
            />
        </TooltipProvider>
    );
}

/** The value cell of the one pair, written in since the caret came to it. */
function writeInCell(screenOf = <Screen />): HTMLElement {
    render(screenOf, { wrapper: Wrapper });

    const cell = screen
        .getAllByRole('textbox', { name: 'Value' })
        .find((each) => each.textContent === HELD);

    if (cell === undefined) {
        throw new Error('the value cell is not drawn');
    }

    cell.focus();
    fireEvent.keyDown(cell, { key: 'a' });
    fireEvent.input(cell, { target: { textContent: WRITTEN } });

    return cell;
}

function paramInUrl(): HTMLElement {
    const token = screen
        .getByRole('textbox', { name: 'URL' })
        .querySelector<HTMLElement>('[data-path-param="id"]');

    if (token === null) {
        throw new Error('the path param is not painted');
    }

    return token;
}

async function expectEscapeInTurns(cell: HTMLElement): Promise<void> {
    expect(cell).toHaveFocus();

    fireEvent.keyDown(cell, { key: 'Escape' });

    await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(cell).toHaveTextContent(WRITTEN);

    fireEvent.keyDown(cell, { key: 'Escape' });

    expect(cell.textContent).toBe(HELD);
}

afterEach(cleanup);

describe('Escape in a cell while a panel hangs from a token', () => {
    it('closes the panel of a variable first, and only then gives the cell its text back', async () => {
        const cell = writeInCell();

        fireEvent.pointerOver(tokenOf(cell, 'baseUrl'));
        await screen.findByRole('dialog', { name: HELD });

        await expectEscapeInTurns(cell);
    });

    it('closes the panel of a path param first, and only then gives the cell its text back', async () => {
        const cell = writeInCell();

        fireEvent.pointerOver(paramInUrl());
        await screen.findByRole('dialog', { name: 'Path id' });

        await expectEscapeInTurns(cell);
    });

    it('gives the cell its text back inside a dialog, which stays open', () => {
        const onOpenChange = vi.fn();
        const cell = writeInCell(
            <Dialog closeLabel="Close" onOpenChange={onOpenChange} open title="Request">
                <Screen />
            </Dialog>,
        );

        fireEvent.keyDown(cell, { key: 'Escape' });

        expect(cell.textContent).toBe(HELD);
        expect(onOpenChange).not.toHaveBeenCalled();
    });
});
