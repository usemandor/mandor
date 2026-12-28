import { useMessages } from '@mandor/i18n';
import { Button, RowList } from '@mandor/ui';

import { useDocumented } from './documented-context.js';
import { DocumentedResponseRow } from './DocumentedResponseRow.js';
import type { DocumentedGroup } from './documented-responses.js';

/** Every response, grouped by where it is written: the request itself, then each level above. */
export function DocumentedList() {
    const { groups } = useDocumented();

    return (
        <div
            className="max-h-1/2 shrink-0 overflow-y-auto pb-gap-tight"
            data-part="documented-list"
        >
            <OwnGroup />
            {groups.map((group) => (
                <LevelGroup group={group} key={group.key} />
            ))}
        </div>
    );
}

function OwnGroup() {
    const messages = useMessages('requests');
    const { onOpenOwn, own } = useDocumented();

    if (own.length === 0) {
        return null;
    }

    return (
        <>
            <p className="flex h-row items-center px-pad-panel text-xs text-text-secondary">
                {messages('requestResponsesOwn')}
            </p>
            <RowList label={messages('requestResponsesOwn')}>
                {own.map((row) => (
                    <DocumentedResponseRow key={row.key} onSelect={onOpenOwn} row={row} />
                ))}
            </RowList>
        </>
    );
}

function LevelGroup({ group }: { group: DocumentedGroup }) {
    const messages = useMessages('requests');
    const { onSelect } = useDocumented();
    const heading = messages('requestResponsesFrom', { name: group.name });

    return (
        <>
            <div className="flex h-row items-center px-pad-panel text-xs text-text-secondary">
                <LevelName heading={heading} path={group.path} />
            </div>
            <RowList label={heading}>
                {group.rows.map((row) => (
                    <DocumentedResponseRow inherited key={row.key} onSelect={onSelect} row={row} />
                ))}
            </RowList>
        </>
    );
}

/** The name of the level, which leads to where its responses are written when it has a tab. */
function LevelName({ heading, path }: { heading: string; path: string | null }) {
    const { onOpenLevel } = useDocumented();

    if (path === null) {
        return <span className="min-w-0 truncate">{heading}</span>;
    }

    return (
        <Button
            className="min-w-0 px-0 text-xs"
            onClick={() => {
                onOpenLevel(path);
            }}
            size="sm"
            variant="link"
        >
            <span className="min-w-0 truncate">{heading}</span>
        </Button>
    );
}
