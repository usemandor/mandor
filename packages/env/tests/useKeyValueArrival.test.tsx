import { askArrival, forgetArrival } from '../../shell/src/arrival/arrival.js';
import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import type { KeyValueColumns, KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { KeyValueTable } from '../src/components/key-value/KeyValueTable.js';

const LINES: readonly KeyValueLine[] = [
    { disabled: false, id: '0', name: 'X-Trace', value: '' },
    { disabled: false, id: '1', name: 'X-Shop', schema: '{"$ref":"Order"}', value: '' },
];
const ASKED = { resource: 'item:a', part: 'headers', name: 'Order' } as const;

function ignore(): void {
    return undefined;
}

function Table() {
    const [columns, setColumns] = useState<KeyValueColumns>({ description: false, value: true });

    return (
        <KeyValueTable
            arrival={{ resource: 'item:a', part: 'headers' }}
            columns={columns}
            environment={undefined}
            lines={LINES}
            onColumnsChange={setColumns}
            onLinesChange={ignore}
            onVariablesChange={ignore}
            title="Headers"
            typed
        />
    );
}

function renderTable(): void {
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Table />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('taking the person to the schema of a row', () => {
    afterEach(() => {
        cleanup();
        forgetArrival();
    });

    it('turns the column on and selects the model in the field of that row', () => {
        askArrival({ ...ASKED, row: 'X-Shop' });
        renderTable();

        expect(document.activeElement?.textContent).toBe('{"$ref":"Order"}');
        expect(window.getSelection()?.toString()).toBe('Order');
    });

    it('moves nothing for a row the table no longer has', () => {
        askArrival({ ...ASKED, row: 'Gone' });
        renderTable();

        expect(screen.queryByRole('textbox', { name: 'Schema' })).toBeNull();
        expect(document.activeElement).toBe(document.body);
    });
});
