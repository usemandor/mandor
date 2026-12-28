import { useMessages } from '@mandor/i18n';
import { cn, IconButton, ListRow, RowActions, RowLabel, Tooltip } from '@mandor/ui';

import { useDocumented } from './documented-context.js';
import type { DocumentedRow } from './documented-responses.js';

type DocumentedResponseRowProps = {
    /** Taken from a level above: it can be set aside or rewritten here. */
    inherited?: boolean | undefined;
    onSelect: (key: string) => void;
    row: DocumentedRow;
};

/** One response: its status, its name and, when it is inherited, what can be done with it. */
export function DocumentedResponseRow({
    inherited = false,
    onSelect,
    row,
}: DocumentedResponseRowProps) {
    const { shown } = useDocumented();

    return (
        <ListRow
            className="mx-gap-tight rounded-md px-pad-control"
            onSelect={() => {
                onSelect(row.key);
            }}
            selected={shown?.row.key === row.key}
        >
            <span
                className={cn(
                    'w-8 shrink-0 text-xs font-semibold tabular-nums',
                    row.off ? 'text-text-secondary' : row.tone,
                )}
            >
                {row.example.status}
            </span>
            <span className={cn('flex min-w-0 items-center', inherited && 'text-text-secondary')}>
                <RowLabel>{row.example.name}</RowLabel>
            </span>
            <DocumentedNote row={row} />
            <DocumentedActions inherited={inherited} row={row} />
        </ListRow>
    );
}

/** What hangs at the end of a row: that it is set aside, or the model its shape calls. */
function DocumentedNote({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const note = row.off ? messages('requestResponseNotHere') : row.model;

    if (note === undefined) {
        return null;
    }

    return <span className="ms-auto min-w-0 truncate text-xs text-text-secondary">{note}</span>;
}

function DocumentedActions({ inherited, row }: { inherited: boolean; row: DocumentedRow }) {
    if (!inherited) {
        return null;
    }

    // Set aside, the way back stands beside the note: laid over the end of the row it would cut it.
    if (row.off) {
        return (
            <span className="flex shrink-0 items-center ps-gap-tight">
                <SetAsideButton row={row} />
            </span>
        );
    }

    return (
        <RowActions>
            <SetAsideButton row={row} />
            <WriteOwnButton row={row} />
        </RowActions>
    );
}

function SetAsideButton({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const { onSetAside } = useDocumented();
    const label = messages(row.off ? 'requestResponseApplyAgain' : 'requestResponseNotHere');

    return (
        <Tooltip content={label}>
            <IconButton
                icon={row.off ? 'discard' : 'circle-slash'}
                label={label}
                onClick={() => {
                    onSetAside(row.example.status, !row.off);
                }}
                size="sm"
            />
        </Tooltip>
    );
}

/** A response set aside is not rewritten: it is taken back first. */
function WriteOwnButton({ row }: { row: DocumentedRow }) {
    const messages = useMessages('requests');
    const { onWriteOwn } = useDocumented();

    if (row.off) {
        return null;
    }

    return (
        <Tooltip content={messages('requestResponseWriteOwn')}>
            <IconButton
                icon="edit"
                label={messages('requestResponseWriteOwn')}
                onClick={() => {
                    onWriteOwn(row.example);
                }}
                size="sm"
            />
        </Tooltip>
    );
}
