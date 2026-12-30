import type { RequestLine } from '@mandor/schema';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { KeyValueTools } from '../src/components/key-value/KeyValueTools.js';
import { patchOf } from '../src/components/key-value/key-value-line.js';
import { keyValueLinesOf } from '../src/components/key-value/key-value-request.js';
import { tableColumnsOf } from '../src/components/key-value/key-value-table-columns.js';
import { KeyValueSchemaCell } from '../src/components/key-value/KeyValueSchemaCell.js';
import { BOTH, mountInTable, mountRowsInTable } from './support/key-value-state.js';

afterEach(cleanup);

const WITH_SCHEMA = { description: false, value: true, schema: true };

/** Radix opens a menu on the pointerdown of its trigger. */
function openMenu(): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Más acciones' }), {
        button: 0,
        ctrlKey: false,
    });
}

describe('the schema column of a table of pairs', () => {
    it('is the last column, only while the table shows it', () => {
        expect(tableColumnsOf({ ...WITH_SCHEMA, description: true }).map(({ id }) => id)).toEqual([
            'handle',
            'check',
            'key',
            'value',
            'description',
            'schema',
        ]);
        expect(tableColumnsOf(BOTH).map(({ id }) => id)).not.toContain('schema');
    });

    it('writes the schema of the row it is typed in', () => {
        const lines = keyValueLinesOf([
            { enabled: true, key: 'x', value: '1' } satisfies RequestLine,
        ]);

        expect(lines[0]?.schema).toBeUndefined();
        expect(patchOf('schema', '{"type":"string"}')).toEqual({ schema: '{"type":"string"}' });
    });

    it('is turned off and on from the menu of a table that has it', () => {
        const { onColumns } = mountInTable(<KeyValueTools />, { columns: WITH_SCHEMA });

        openMenu();
        fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Schema' }));

        expect(onColumns).toHaveBeenLastCalledWith({ ...WITH_SCHEMA, schema: false });
    });

    it('is not offered by a table that does not have it', () => {
        mountInTable(<KeyValueTools />, { columns: BOTH });

        openMenu();

        expect(screen.queryByRole('menuitemcheckbox', { name: 'Schema' })).toBeNull();
    });
});

describe('the schema of a row', () => {
    it('is typed as text and handed to its row, only while the column shows', () => {
        const onChange = vi.fn();

        mountRowsInTable(
            <tr>
                <KeyValueSchemaCell onChange={onChange} value="{}" />
            </tr>,
            { columns: WITH_SCHEMA },
        );

        const schema = screen.getByRole('textbox', { name: 'Schema' });

        fireEvent.focus(schema);
        schema.textContent = '{"type":"integer"}';
        fireEvent.input(schema);

        expect(onChange).toHaveBeenLastCalledWith('{"type":"integer"}');
    });

    it('takes no cell of a table without it', () => {
        mountRowsInTable(
            <tr>
                <KeyValueSchemaCell onChange={() => undefined} value="{}" />
            </tr>,
            { columns: BOTH },
        );

        expect(screen.queryByRole('textbox', { name: 'Schema' })).toBeNull();
    });
});
