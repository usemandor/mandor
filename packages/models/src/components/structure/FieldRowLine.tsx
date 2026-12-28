import { useMessages } from '@mandor/i18n';
import { Button, cn, IconButton } from '@mandor/ui';

import type { FieldRow } from '../../lib/model-fields.js';
import { openModel } from '../../lib/open-model.js';

type FieldRowLineProps = { row: FieldRow; onToggle: (id: string) => void };

/** The room a level takes before its names; past the last step they stay where they are. */
const INDENT = ['', 'ps-5', 'ps-10', 'ps-15', 'ps-20'] as const;

/** One field: its name, what it takes and what it says of itself. */
export function FieldRowLine({ row, onToggle }: FieldRowLineProps) {
    const messages = useMessages('models');

    return (
        <tr data-part="model-field">
            <td>
                <span
                    className={cn(
                        'flex min-w-0 items-center gap-gap-tight',
                        INDENT[Math.min(row.level, INDENT.length - 1)],
                    )}
                >
                    <FieldTwistie onToggle={onToggle} row={row} />
                    <span className="min-w-0 truncate">{row.name}</span>
                    <FieldOwed required={row.required} label={messages('required')} />
                </span>
            </td>
            <td className="text-text-secondary">
                <FieldType row={row} />
            </td>
            <td className="text-text-secondary">{row.description}</td>
        </tr>
    );
}

function FieldTwistie({ row, onToggle }: FieldRowLineProps) {
    const messages = useMessages('models');

    if (row.open === undefined) {
        return <span aria-hidden className="size-icon-md shrink-0" />;
    }

    return (
        <IconButton
            aria-expanded={row.open}
            icon={row.open ? 'chevron-down' : 'chevron-right'}
            iconSize="sm"
            label={messages(row.open ? 'closeField' : 'openField', { name: row.name })}
            onClick={() => {
                onToggle(row.id);
            }}
            size="xs"
        />
    );
}

function FieldOwed({ required, label }: { required: boolean; label: string }) {
    if (!required) {
        return null;
    }

    return (
        <span className="text-text-error" data-part="model-field-required" title={label}>
            <span aria-hidden>*</span>
            <span className="sr-only">{label}</span>
        </span>
    );
}

function FieldType({ row }: { row: FieldRow }) {
    if (row.model === undefined) {
        return <FieldListWords list={row.list} words={row.type} />;
    }

    return <FieldModelLink list={row.list} name={row.model} />;
}

function FieldListWords({ list, words }: { list: boolean; words: string }) {
    const messages = useMessages('models');

    if (!list) {
        return <>{words}</>;
    }

    return <>{`${messages('listOf')} ${words}`}</>;
}

/** The model a field calls, which its name opens. */
function FieldModelLink({ list, name }: { list: boolean; name: string }) {
    const messages = useMessages('models');

    return (
        <span className="flex min-w-0 flex-wrap items-center gap-x-gap-tight">
            <ListPrefix list={list} words={messages('listOf')} />
            <Button
                // As tall as its line and flush with the words of the other cells.
                className="-my-1 max-w-full px-0 text-text-info underline"
                onClick={(event) => {
                    openModel(name, { aside: event.altKey });
                }}
                size="sm"
                variant="link"
            >
                <span className="min-w-0 truncate">{name}</span>
            </Button>
        </span>
    );
}

function ListPrefix({ list, words }: { list: boolean; words: string }) {
    if (!list) {
        return null;
    }

    return <span className="shrink-0">{words}</span>;
}
