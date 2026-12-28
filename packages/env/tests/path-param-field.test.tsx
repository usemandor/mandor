import type { RequestLine } from '@mandor/schema';
import { caretOffsetIn, placeCaretAt } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VariableInput } from '../src/components/field/VariableInput.js';
import type { PathField } from '../src/lib/path-field.js';
import { ENVIRONMENT, tokenOf, Wrapper } from './support/variable-field.js';

const URL = '{{baseUrl}}a/:id';
const ROWS: RequestLine[] = [{ enabled: true, key: 'id', value: '{{deviceType}}' }];

type FieldProps = {
    onValueChange: (name: string, value: string) => void;
    start?: PathField['rows'] | undefined;
};

function Field({ onValueChange, start = ROWS }: FieldProps) {
    const [rows, setRows] = useState<PathField['rows']>(start);

    return (
        <VariableInput
            environment={ENVIRONMENT}
            label="URL"
            onChange={() => undefined}
            onVariablesChange={() => undefined}
            path={{
                onValueChange: (name, value) => {
                    setRows([{ enabled: true, key: name, value }]);
                    onValueChange(name, value);
                },
                rows,
            }}
            value={URL}
        />
    );
}

function draw(onValueChange = vi.fn(), start?: PathField['rows']): HTMLElement {
    render(<Field onValueChange={onValueChange} start={start} />, { wrapper: Wrapper });

    return screen.getByRole('textbox', { name: 'URL' });
}

function paramOf(textbox: HTMLElement): HTMLElement {
    const token = textbox.querySelector<HTMLElement>('[data-path-param="id"]');

    if (token === null) {
        throw new Error('the path param is not painted');
    }

    return token;
}

async function panel(): Promise<HTMLElement> {
    return screen.findByRole('dialog', { name: 'Path id' });
}

afterEach(cleanup);

// Tries HoveredParam, PathParamPopover, MissingNotice, TokenPopover, HoveredVariable,
// useTokenReach and caret-anchor together, through the one field that wires them.
describe('a path param in the url field', () => {
    it('opens under the pointer with its value to read and write', async () => {
        const onValueChange = vi.fn();

        fireEvent.pointerOver(paramOf(draw(onValueChange)));

        const dialog = await panel();
        const value = within(dialog).getByRole('textbox', { name: 'Path value' });

        expect(dialog).toHaveTextContent('Path');
        expect(value).toHaveTextContent('{{deviceType}}');

        fireEvent.input(value, { target: { textContent: '42' } });

        expect(onValueChange).toHaveBeenCalledWith('id', '42');
    });

    it('says a name switched off as it says a variable is missing, and switches it on', async () => {
        const onValueChange = vi.fn();
        const off = [{ enabled: false, key: 'id', value: '7' }];

        fireEvent.pointerOver(paramOf(draw(onValueChange, off)));

        const dialog = await panel();

        expect(dialog).toHaveTextContent('It is switched off in Path.');
        expect(within(dialog).queryByRole('textbox')).toBeNull();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Switch it on' }));

        expect(onValueChange).toHaveBeenCalledWith('id', '7');
        expect(within(dialog).getByRole('textbox', { name: 'Path value' })).toHaveFocus();
    });

    it.each([
        { state: 'a blank value', rows: [{ enabled: true, key: 'id', value: '' }] },
        { state: 'no row yet, as the table shows it', rows: [] },
    ])('gives $state its field, with no notice', async ({ rows }) => {
        const onValueChange = vi.fn();

        fireEvent.pointerOver(paramOf(draw(onValueChange, rows)));

        const dialog = await panel();
        const value = within(dialog).getByRole('textbox', { name: 'Path value' });

        expect(within(dialog).queryByRole('button')).toBeNull();

        fireEvent.input(value, { target: { textContent: '9' } });

        expect(onValueChange).toHaveBeenCalledWith('id', '9');
    });

    it('stays while the pointer reads a variable of its value', async () => {
        fireEvent.pointerOver(paramOf(draw()));

        const value = within(await panel()).getByRole('textbox', { name: 'Path value' });

        vi.useFakeTimers();
        fireEvent.pointerOver(tokenOf(value, 'deviceType'));
        // Longer than the wait a panel takes to open: a second one would have closed this one.
        await act(() => vi.advanceTimersByTimeAsync(1000));
        vi.useRealTimers();

        expect(screen.getByRole('dialog', { name: 'Path id' })).toBeInTheDocument();
        expect(screen.queryByRole('dialog', { name: '{{deviceType}}' })).toBeNull();
    });

    it('opens from the keyboard with the focus in its value, and gives it back on Escape', async () => {
        const textbox = draw();

        textbox.focus();
        placeCaretAt(textbox, URL.length - 1);
        fireEvent.keyDown(textbox, { altKey: true, key: 'ArrowDown' });

        const value = within(await panel()).getByRole('textbox', { name: 'Path value' });

        expect(value).toHaveFocus();

        fireEvent.keyDown(value, { key: 'Escape' });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(textbox).toHaveFocus();
        expect(caretOffsetIn(textbox)).toBe(URL.length - 1);
    });

    it('opens a variable from the keyboard the same way', async () => {
        const textbox = draw();

        textbox.focus();
        placeCaretAt(textbox, 3);
        fireEvent.keyDown(textbox, { altKey: true, key: 'ArrowDown' });

        expect(await screen.findByRole('dialog', { name: '{{baseUrl}}' })).toBeInTheDocument();
    });
});
