import { useMessages } from '@mandor/i18n';
import { Input, TableLeadCell } from '@mandor/ui';
import { type ReactNode, useEffect, useRef } from 'react';

import { VariableInput } from '../field/VariableInput.js';
import { useKeyValueTable } from './key-value-context.js';
import type { KeyValueCell } from './key-value-line.js';
import { KeyValueContentTypeCell } from './KeyValueContentTypeCell.js';
import { KeyValuePartKind } from './KeyValuePartKind.js';
import { KeyValueDescriptionCell } from './KeyValueDescriptionCell.js';
import { KeyValueKeyInput } from './KeyValueKeyInput.js';
import { KeyValueSchemaCell } from './KeyValueSchemaCell.js';
import { walkGrid } from './key-value-walk.js';

/**
 * The empty row that is always at the end. It holds no line: writing in it is what brings
 * one, so the table has no add button and no count of rows to keep true. The tabulator
 * reaches it like any row, and an arrow that walks past the last line lands here.
 */
export function KeyValueGhostRow(): ReactNode {
    const messages = useMessages('environment');
    const table = useKeyValueTable();
    const row = useRef<HTMLTableRowElement>(null);
    const delivered = useRef(false);

    useEffect(() => {
        const node = row.current;

        if (node === null) {
            return;
        }

        // The blur of the cell the focus just left delivers the ghost's leftover text again:
        // one delivery per visit, and a visit to any cell of the row accepts anew. What a cell
        // still shows was delivered already, so it goes as the cell is entered.
        const gain = (event: FocusEvent): void => {
            delivered.current = false;

            if (event.target instanceof HTMLElement && event.target.matches('[contenteditable]')) {
                event.target.textContent = '';
            }
        };

        // Capture: focus does not bubble, and what a cell opens in a portal is not in the row.
        node.addEventListener('focus', gain, true);

        return () => {
            node.removeEventListener('focus', gain, true);
        };
    }, []);

    if (table.fixedKeys) {
        return null;
    }

    const spawn = (cell: KeyValueCell, value: string): void => {
        if (value.trim() === '' || delivered.current) {
            return;
        }

        delivered.current = true;
        table.spawnLine(cell, value);
    };

    return (
        <tr data-ghost="true" data-kv-row="ghost" data-part="key-value-row" ref={row}>
            <TableLeadCell />
            <GhostSwitch />
            <td data-kv-cell="key" data-part="key-value-cell">
                <KeyValueKeyInput
                    label={messages('keyValueColumnKey')}
                    onValueChange={(value) => {
                        spawn('key', value);
                    }}
                    placeholder={messages('keyValueColumnKey')}
                    value=""
                />
                <KeyValuePartKind
                    kind="text"
                    onKindChange={(kind) => {
                        table.spawnLine('key', '', { kind });
                    }}
                />
            </td>
            <GhostValueCell spawn={spawn} />
            <KeyValueContentTypeCell
                onChange={(value) => {
                    spawn('contentType', value);
                }}
                value=""
            />
            <KeyValueDescriptionCell
                asks={table.multipart}
                onChange={(value) => {
                    spawn('description', value);
                }}
                value=""
            />
            <KeyValueSchemaCell
                onChange={(value) => {
                    spawn('schema', value);
                }}
                value=""
            />
        </tr>
    );
}

type Spawn = (cell: KeyValueCell, value: string) => void;

function GhostValueCell({ spawn }: { spawn: Spawn }) {
    const table = useKeyValueTable();

    if (!table.columns.value) {
        return null;
    }

    return (
        <td data-kv-cell="value" data-part="key-value-cell">
            <GhostValueInput spawn={spawn} />
        </td>
    );
}

function GhostValueInput({ spawn }: { spawn: Spawn }) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.variables) {
        return (
            <VariableInput
                className="min-w-0 flex-1"
                environment={table.environment}
                label={messages('keyValueColumnValue')}
                onKeyDown={walkGrid}
                onChange={(value) => {
                    spawn('value', value);
                }}
                onVariablesChange={table.onVariablesChange}
                placeholder={messages('keyValueColumnValue')}
                value=""
                variant="flat"
            />
        );
    }

    return (
        <Input
            className="min-w-0 flex-1"
            label={messages('keyValueColumnValue')}
            onKeyDown={walkGrid}
            onValueChange={(value) => {
                spawn('value', value);
            }}
            placeholder={messages('keyValueColumnValue')}
            value=""
            variant="flat"
        />
    );
}

function GhostSwitch() {
    const { checkable } = useKeyValueTable();

    if (!checkable) {
        return null;
    }

    return <TableLeadCell />;
}
