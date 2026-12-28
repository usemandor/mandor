import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExampleExpectedTable } from '../../../../../../src/renderer/features/requests/components/examples/ExampleExpectedTable.js';
import { AppProviders } from '../../../../support/app-providers.js';

afterEach(cleanup);

describe('what an example declares, written by hand (ExampleExpectedTable)', () => {
    it('shows the rows with no switch to send them', () => {
        render(
            <ExampleExpectedTable
                onWrite={vi.fn()}
                rows={[{ name: 'x-a', value: '1' }]}
                title="Headers"
            />,
            {
                wrapper: AppProviders,
            },
        );

        expect(screen.getAllByRole('textbox', { name: 'Key' })[0]).toHaveTextContent('x-a');
        expect(screen.queryByRole('checkbox')).toBeNull();
    });

    it('writes a line edited in place', () => {
        const onWrite = vi.fn();

        render(
            <ExampleExpectedTable
                onWrite={onWrite}
                rows={[{ name: 'x-a', value: '1' }]}
                title="Headers"
            />,
            {
                wrapper: AppProviders,
            },
        );

        const key = screen.getAllByRole('textbox', { name: 'Key' })[0];

        if (key === undefined) {
            throw new Error('The line has no key field.');
        }

        key.textContent = 'x-b';
        fireEvent.input(key);

        expect(onWrite).toHaveBeenLastCalledWith([{ name: 'x-b', value: '1' }]);
    });

    it('follows the example when another hand moves it', () => {
        const { rerender } = render(
            <ExampleExpectedTable
                onWrite={vi.fn()}
                rows={[{ name: 'x-a', value: '1' }]}
                title="Headers"
            />,
            { wrapper: AppProviders },
        );

        rerender(
            <ExampleExpectedTable
                onWrite={vi.fn()}
                rows={[{ name: 'x-c', value: '3' }]}
                title="Headers"
            />,
        );

        expect(screen.getAllByRole('textbox', { name: 'Key' })[0]).toHaveTextContent('x-c');
    });

    const TOTAL = { description: 'How many', name: 'X-Total', schema: '{}', value: '3' };

    it('shows the description and the schema of the headers that say them', () => {
        render(<ExampleExpectedTable noted onWrite={vi.fn()} rows={[TOTAL]} title="Headers" />, {
            wrapper: AppProviders,
        });

        expect(screen.getAllByRole('textbox', { name: 'Description' })[0]).toHaveTextContent(
            'How many',
        );
        expect(screen.getAllByRole('textbox', { name: 'Schema' })[0]).toHaveTextContent('{}');
    });

    it('draws neither column while no header says them, and offers both', () => {
        render(
            <ExampleExpectedTable
                noted
                onWrite={vi.fn()}
                rows={[{ name: 'x-a', value: '1' }]}
                title="Headers"
            />,
            { wrapper: AppProviders },
        );

        expect(screen.queryByRole('textbox', { name: 'Schema' })).toBeNull();

        fireEvent.pointerDown(screen.getByRole('button', { name: 'More actions' }), {
            button: 0,
            ctrlKey: false,
        });

        expect(screen.getByRole('menuitemcheckbox', { name: 'Schema' })).not.toBeChecked();
        expect(screen.getByRole('menuitemcheckbox', { name: 'Description' })).not.toBeChecked();
    });

    it('keeps a column shown while its last text is being erased', () => {
        const onWrite = vi.fn();

        render(<ExampleExpectedTable noted onWrite={onWrite} rows={[TOTAL]} title="Headers" />, {
            wrapper: AppProviders,
        });

        const [schema] = screen.getAllByRole('textbox', { name: 'Schema' });

        if (schema === undefined) {
            throw new Error('the schema column is not drawn');
        }

        fireEvent.focus(schema);
        schema.textContent = '';
        fireEvent.input(schema);

        expect(screen.getAllByRole('textbox', { name: 'Schema' })[0]).toHaveTextContent('');
        expect(onWrite).toHaveBeenLastCalledWith([
            { description: 'How many', name: 'X-Total', value: '3' },
        ]);
    });
});
