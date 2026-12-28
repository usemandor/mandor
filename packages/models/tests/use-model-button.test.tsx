import { success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { EditorRail } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UseModelButton } from '../src/components/picker/UseModelButton.js';
import { AppProviders } from './support/app-providers.js';
import { folderNode, modelNode, openWorkspace } from './support/model-tree.js';

const MONEY = { ...modelNode('Money', 'shop'), description: '# An amount' };
const TREE = [folderNode('shop', 'Shop', [MONEY]), modelNode('Card')];
const SCHEMA = '{"properties": {"total": {}}}';
const onChange = vi.fn();
const placeCaret = vi.fn();

beforeEach(() => {
    openWorkspace(TREE);
});

afterEach(() => {
    cleanup();
    onChange.mockReset();
    placeCaret.mockReset();
});

function open(text = SCHEMA, caret = SCHEMA.indexOf('{}') + 1): void {
    render(
        <AppProviders>
            <EditorRail label="Rail">
                <UseModelButton
                    editorOf={() => ({ caret: () => caret, placeCaret })}
                    onChange={onChange}
                    text={text}
                />
            </EditorRail>
        </AppProviders>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use a model' }));
}

function write(field: HTMLElement, value: string): void {
    field.textContent = value;
    fireEvent.input(field);
}

function options(): (string | null)[] {
    return screen.queryAllByRole('option').map((option) => option.textContent);
}

function press(key: string): void {
    fireEvent.keyDown(screen.getByRole('searchbox'), { key });
}

/** `ModelPicker` draws a `ModelPickerRow` per model and `SaveAsModelRow` last. */
describe('choosing a model from a schema editor', () => {
    it('lists each with its description and folder, and last the way to save one', () => {
        open();

        expect(options()).toEqual(['MoneyAn amountShop', 'Card', 'Save this schema as a model']);
    });

    it('writes the `$ref` of the one clicked where the caret stands', () => {
        open();
        fireEvent.click(screen.getByRole('option', { name: 'Card' }));

        expect(JSON.parse(String(onChange.mock.lastCall?.[0]))).toEqual({
            properties: { total: { $ref: 'Card' } },
        });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('narrows by name or folder, and takes the one the arrows reach with Enter', () => {
        open();
        write(screen.getByRole('searchbox'), 'shop');

        expect(options()).toEqual(['MoneyAn amountShop', 'Save this schema as a model']);

        press('ArrowDown');
        press('ArrowUp');
        press('Enter');

        expect(String(onChange.mock.lastCall?.[0])).toContain('"Money"');
    });

    it('says why it has none to offer, and offers no saving of an empty schema', () => {
        open('');
        write(screen.getByRole('searchbox'), 'zzz');

        expect(screen.getByRole('listbox')).toHaveTextContent('No model matches');
        expect(options()).toEqual([]);

        cleanup();
        openWorkspace();
        open('');

        expect(screen.getByRole('listbox')).toHaveTextContent('No models yet');
    });
});

/** `ModelNameField` takes the place of the list while the new model is named. */
describe('saving a schema as a model', () => {
    function startSaving(): HTMLElement {
        open();
        fireEvent.click(screen.getByRole('option', { name: 'Save this schema as a model' }));

        return screen.getByRole('textbox', { name: 'Model name' });
    }

    it('makes the model with the schema and leaves a `$ref` to it', async () => {
        const create = vi.spyOn(bridge.model, 'create').mockResolvedValue(success('Order'));
        const field = startSaving();

        expect(field).toHaveTextContent('Model');

        write(field, 'Order');
        await act(() => {
            fireEvent.keyDown(field, { key: 'Enter' });

            return Promise.resolve();
        });

        expect(create).toHaveBeenCalledWith({
            workspaceId: 'events',
            name: 'Order',
            folder: '',
            description: '',
            schema: SCHEMA,
        });
        expect(JSON.parse(String(onChange.mock.lastCall?.[0]))).toEqual({ $ref: 'Order' });
    });

    it('says in the field that a name is taken, and keeps asking', () => {
        const field = startSaving();

        write(field, 'money');
        fireEvent.keyDown(field, { key: 'Enter' });

        expect(field).toHaveAttribute('aria-invalid', 'true');
        expect(onChange).not.toHaveBeenCalled();
    });

    /** The schema on screen is replaced: leaving the field must not do that on its own. */
    it('makes nothing when the field is left', () => {
        const create = vi.spyOn(bridge.model, 'create');

        fireEvent.blur(startSaving());

        expect(screen.getByRole('searchbox')).toBeInTheDocument();
        expect(create).not.toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('goes back to the list with Escape, having made nothing', () => {
        const create = vi.spyOn(bridge.model, 'create');

        fireEvent.keyDown(startSaving(), { key: 'Escape' });

        expect(screen.getByRole('searchbox')).toBeInTheDocument();
        expect(create).not.toHaveBeenCalled();
    });
});

/** Where the focus goes once the panel closes. */
describe('the focus after choosing a model', () => {
    function written(): string {
        return String(onChange.mock.lastCall?.[0]);
    }

    function afterReference(name: string): number {
        return written().indexOf(`"${name}"`) + name.length + 2;
    }

    it('goes to the editor, with the caret after the `$ref` written', async () => {
        open();
        fireEvent.click(screen.getByRole('option', { name: 'Card' }));

        await waitFor(() => {
            expect(placeCaret).toHaveBeenCalledWith(afterReference('Card'));
        });
        expect(screen.getByRole('button', { name: 'Use a model' })).not.toHaveFocus();
    });

    it('goes there too after saving the schema as a model', async () => {
        vi.spyOn(bridge.model, 'create').mockResolvedValue(success('Order'));
        open();
        fireEvent.click(screen.getByRole('option', { name: 'Save this schema as a model' }));
        const field = screen.getByRole('textbox', { name: 'Model name' });

        write(field, 'Order');
        fireEvent.keyDown(field, { key: 'Enter' });

        await waitFor(() => {
            expect(placeCaret).toHaveBeenCalledWith(afterReference('Order'));
        });
    });

    it('goes back to the button with Escape', async () => {
        open();
        fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });

        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Use a model' })).toHaveFocus();
        });
        expect(placeCaret).not.toHaveBeenCalled();
    });
});
