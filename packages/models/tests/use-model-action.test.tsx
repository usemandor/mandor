// What an empty view offers of the models: `UseModelAction`, over `ModelPickerPopover`.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UseModelAction } from '../src/components/picker/UseModelAction.js';
import { AppProviders } from './support/app-providers.js';
import { modelNode, openWorkspace } from './support/model-tree.js';

const onChange = vi.fn();
const placeCaret = vi.fn();

beforeEach(() => {
    openWorkspace([modelNode('Money'), modelNode('Card')]);
    onChange.mockReset();
    placeCaret.mockReset();
});

afterEach(cleanup);

describe('choosing a model from a view with no schema yet (UseModelAction)', () => {
    it('offers the models with no way to save, and writes the `$ref` as the whole schema', async () => {
        render(
            <AppProviders>
                <UseModelAction
                    editorOf={() => ({ caret: () => 0, placeCaret })}
                    onChange={onChange}
                />
            </AppProviders>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Use a model' }));

        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            'Money',
            'Card',
        ]);

        fireEvent.click(screen.getByRole('option', { name: 'Card' }));

        const written = String(onChange.mock.lastCall?.[0]);

        expect(JSON.parse(written)).toEqual({ $ref: 'Card' });
        await waitFor(() => {
            expect(placeCaret).toHaveBeenCalledWith(written.indexOf('"Card"') + 6);
        });
    });
});
