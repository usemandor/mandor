import { useMessages } from '@mandor/i18n';
import { Button, cn, IconButton } from '@mandor/ui';

import type { ComponentType } from 'react';

import type { FieldRow } from '../../lib/model-fields.js';
import { openModel } from '../../lib/open-model.js';
import type { TypePart } from '../../lib/type-parts.js';

type FieldRowLineProps = { row: FieldRow; onToggle: (id: string) => void };

/** The room a level takes before its names; past the last step they stay where they are. */
const INDENT = ['', 'ps-3', 'ps-6', 'ps-9', 'ps-12'] as const;

/** How each thing a field may take is written. */
const NAMES: Readonly<Record<TypePart['said'], ComponentType<{ text: string }>>> = {
    model: FieldModelLink,
    missing: FieldMissingModel,
    word: FieldWord,
};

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
                    <span className="min-w-0 wrap-break-word">{row.name}</span>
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
    const messages = useMessages('models');

    return (
        <span className="flex min-w-0 flex-wrap items-center gap-x-gap-tight">
            <ListPrefix list={row.list} words={messages('listOf')} />
            {row.types.map((type, index) => (
                <FieldTypePart first={index === 0} key={`${type.said} ${type.text}`} type={type} />
            ))}
        </span>
    );
}

function FieldTypePart({ first, type }: { first: boolean; type: TypePart }) {
    const Name = NAMES[type.said];

    return (
        // The bar goes with what follows it when a narrow column breaks the line.
        <span className="flex max-w-full min-w-0 items-center gap-x-gap-tight">
            <FieldOr first={first} />
            <Name text={type.text} />
        </span>
    );
}

function FieldOr({ first }: { first: boolean }) {
    if (first) {
        return null;
    }

    return <span className="shrink-0">|</span>;
}

function FieldWord({ text }: { text: string }) {
    return <span className="min-w-0 wrap-break-word">{text}</span>;
}

function FieldMissingModel({ text }: { text: string }) {
    const messages = useMessages('models');

    return (
        <span className="min-w-0 wrap-break-word">{messages('missingModel', { name: text })}</span>
    );
}

/** The model a field calls, which its name opens. */
function FieldModelLink({ text }: { text: string }) {
    return (
        <Button
            // As tall as its line and flush with the words of the other cells.
            className="-my-1 max-w-full px-0 text-text-info underline"
            onClick={(event) => {
                openModel(text, { aside: event.altKey });
            }}
            size="sm"
            variant="link"
        >
            <span className="min-w-0 truncate">{text}</span>
        </Button>
    );
}

function ListPrefix({ list, words }: { list: boolean; words: string }) {
    if (!list) {
        return null;
    }

    return <span className="shrink-0">{words}</span>;
}
