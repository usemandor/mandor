import { SlidersIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { saidMetaOf } from '@mandor/interop-core';
import { Badge, Checkbox, IconButton, TableLeadCell, TableRowActions, Tooltip } from '@mandor/ui';
import type { ReactNode } from 'react';

import { useKeyValueTable } from './key-value-context.js';
import type { KeyValueLine } from './key-value-line.js';
import { KeyValueCell } from './KeyValueCell.js';
import { KeyValueCommand } from './KeyValueCommand.js';
import { KeyValueContentTypeCell } from './KeyValueContentTypeCell.js';
import { KeyValueDescriptionCell } from './KeyValueDescriptionCell.js';
import { KeyValueDragHandle } from './KeyValueDragHandle.js';
import { KeyValueLineKey } from './KeyValueLineKey.js';
import { KeyValueOverride } from './KeyValueOverride.js';
import { KeyValuePartKind } from './KeyValuePartKind.js';
import { KeyValueSchemaCell } from './KeyValueSchemaCell.js';
import { KeyValueValueCell } from './KeyValueValueCell.js';
import { TypePopover } from './TypePopover.js';

type KeyValueLineProps = {
    line: KeyValueLine;
};

type KeyValueRowProps = KeyValueLineProps & {
    /** Where the pair stands in the whole table, drawn or not. */
    index: number;
    /** Measures the row once drawn: a pair is as tall as its fields, not a line of the scale. */
    measure: (node: Element | null) => void;
};

/**
 * One pair of the table: whether it is sent, its key, its value — spoken in the voice the
 * table was given — and, hovering, the ways out: the mark of secret when the table carries
 * them, the type, and the door. The handle carries it across the table; the order the rows
 * keep is the order the pairs go out in.
 */
export function KeyValueRow({ index, line, measure }: KeyValueRowProps): ReactNode {
    const table = useKeyValueTable();

    return (
        <tr
            className="group"
            data-disabled={line.disabled || undefined}
            data-dragging={table.dragId === line.id || undefined}
            data-index={index}
            data-kv-row={line.id}
            data-part="key-value-row"
            ref={measure}
        >
            <KeyValueDragHandle line={line} />
            <LineSwitch line={line} />
            <KeyValueCell column="key" text={line.name}>
                <KeyValueLineKey line={line} />
                <KeyValueTypeBadge line={line} />
                <KeyValuePartKind
                    kind={line.kind ?? 'text'}
                    onKindChange={(kind) => {
                        table.editLine(line.id, { kind });
                    }}
                />
            </KeyValueCell>
            <KeyValueValueColumn line={line} />
            <KeyValueContentTypeCell
                onChange={(contentType) => {
                    table.editLine(line.id, { contentType });
                }}
                value={line.contentType ?? ''}
            />
            <KeyValueDescriptionCell
                onChange={(description) => {
                    table.editLine(line.id, { description });
                }}
                value={line.description ?? ''}
            />
            <KeyValueSchemaCell
                onChange={(schema) => {
                    table.editLine(line.id, { schema });
                }}
                value={line.schema ?? ''}
            />
            <LineActions line={line} />
        </tr>
    );
}

/** The ways out of a line; a row with none has no cell for them to lie over its last column. */
function LineActions({ line }: KeyValueLineProps) {
    const { fixedKeys, secretable, typed } = useKeyValueTable();

    if (fixedKeys && !secretable && !typed) {
        return null;
    }

    return (
        <TableRowActions>
            <KeyValueSecretToggle line={line} />
            <KeyValueTypeAction line={line} />
            <LineRemove line={line} />
        </TableRowActions>
    );
}

function LineRemove({ line }: KeyValueLineProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (table.fixedKeys) {
        return null;
    }

    return (
        <Tooltip content={messages('entryRemove')}>
            <IconButton
                className="text-text-secondary"
                icon="delete"
                label={messages('entryRemove')}
                onClick={() => {
                    table.removeLine(line.id);
                }}
                size="sm"
            />
        </Tooltip>
    );
}

function KeyValueTypeBadge({ line }: KeyValueLineProps) {
    const type = saidMetaOf(line)?.type;

    if (type === undefined) {
        return null;
    }

    return (
        <span className="ms-gap-icon-text shrink-0">
            <Badge tone="neutral">{type}</Badge>
        </span>
    );
}

function KeyValueValueColumn({ line }: KeyValueLineProps) {
    const table = useKeyValueTable();

    if (!table.columns.value) {
        return null;
    }

    const hidden = (line.secret === true && table.secretable) || line.kind === 'file';

    return (
        <KeyValueCell column="value" text={hidden ? undefined : line.value}>
            <KeyValueValueCell line={line} />
            <KeyValueOverride line={line} />
        </KeyValueCell>
    );
}

function KeyValueSecretToggle({ line }: KeyValueLineProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (!table.secretable) {
        return null;
    }

    return (
        <IconButton
            active={line.secret}
            icon="eye-closed"
            label={messages('variableSecret')}
            onClick={() => {
                table.editLine(line.id, { secret: !line.secret });
            }}
            size="sm"
        />
    );
}

function KeyValueTypeAction({ line }: KeyValueLineProps) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (!table.typed) {
        return null;
    }

    return (
        <TypePopover
            line={line}
            onChange={(patch) => {
                table.editLine(line.id, patch);
            }}
        >
            <KeyValueCommand
                className="gap-gap-icon-text px-gap-tight text-sm text-text-secondary @max-md:w-control-sm @max-md:px-0 enabled:hover:text-text-primary"
                label={messages('keyValueType')}
            >
                <SlidersIcon size="md" />
                <span className="@max-md:sr-only" data-part="key-value-word">
                    {messages('keyValueType')}
                </span>
            </KeyValueCommand>
        </TypePopover>
    );
}

function LineSwitch({ line }: { line: KeyValueLine }) {
    const messages = useMessages('environment');
    const table = useKeyValueTable();

    if (!table.checkable) {
        return null;
    }

    if (table.fixedKeys) {
        return <TableLeadCell />;
    }

    return (
        <TableLeadCell>
            <Checkbox
                checked={!line.disabled}
                label={messages('entrySends')}
                onCheckedChange={(checked) => {
                    table.editLine(line.id, { disabled: !checked });
                }}
            />
        </TableLeadCell>
    );
}
