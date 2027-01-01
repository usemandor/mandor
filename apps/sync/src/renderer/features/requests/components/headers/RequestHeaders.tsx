import { itemPartsOf } from '@mandor/collections';
import {
    KEY_HEADER_NAMES,
    KeyValueTable,
    keyValueLinesOf,
    requestLinesOf,
    type KeyValueColumns,
    useFolderChain,
} from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import {
    authChainOf,
    type Environment,
    inheritedHeaders,
    itemParentOf,
    type SendableItem,
    type SendableKind,
    type RequestLine,
    type Variable,
} from '@mandor/schema';
import { useShellStore } from '@mandor/shell';
import type { ReactNode } from 'react';
import { useRemembered } from '@mandor/ui';

import { headerAutoLinesOf } from '../../lib/header-auto-lines.js';
import {
    headerAutoRowOf,
    headerAutoSectionOf,
    type HeaderAutoSection,
} from '../../lib/header-auto-row.js';
import { InheritedHeaders } from './InheritedHeaders.js';

type RequestHeadersProps = {
    environment: Environment | undefined;
    /** What changed in the headers, as a patch: the owner decides how and when it is written. */
    onChange: (headers: RequestLine[]) => void;
    /** The section a deep link from a row the app adds lands on. */
    onFollow: (section: HeaderAutoSection) => void;
    /** The variables the headers name and nobody declared, handed over to be declared. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    request: SendableItem;
    resource: string;
};

/** What each kind calls the table: the headers of a gRPC call are its metadata. */
const TABLE_TITLES: Readonly<Record<SendableKind, 'headers' | 'metadata'>> = {
    graphql: 'headers',
    grpc: 'metadata',
    request: 'headers',
};

/** The columns the headers table opens with: what each pair carries, without its description. */
const OPENING_COLUMNS: KeyValueColumns = { description: false, value: true };

/**
 * The headers of the request as one table: keys the suggestions complete, and the rows the
 * request itself adds — the one its auth stands for, the type its body carries, the defaults
 * a solid send lays, the ones the layer that dials computes — said struck out when a written
 * row takes them over. A row the app adds speaks its way out: the deep link lands on the tab
 * where that thing is set. Under the table, what the levels above hand down.
 */
export function RequestHeaders({
    environment,
    onChange,
    onFollow,
    onVariablesChange,
    request,
    resource,
}: RequestHeadersProps): ReactNode {
    const labels = useMessages('requests');
    const [columns, setColumns] = useRemembered<KeyValueColumns>(
        'shown-columns:headers',
        OPENING_COLUMNS,
    );
    const parts = itemPartsOf(resource);
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const levels = useFolderChain(workspaceId, itemParentOf(parts?.path ?? null));
    const { inherited } = inheritedHeaders(levels, request.headers);
    const laid = headerAutoLinesOf(request, authChainOf(levels), inherited);
    const autoLines = laid.map((each) => headerAutoRowOf(each, labels));

    return (
        <div className="flex min-h-0 flex-col gap-gap-group" data-part="request-headers">
            <KeyValueTable
                arrival={{ resource, part: 'headers' }}
                autoLines={autoLines}
                columns={columns}
                environment={environment}
                headers
                keySuggestions={KEY_HEADER_NAMES}
                lines={keyValueLinesOf(request.headers)}
                onAutoFollow={(id) => {
                    const section = headerAutoSectionOf(laid, id);

                    if (section !== undefined) {
                        onFollow(section);
                    }
                }}
                onColumnsChange={setColumns}
                onLinesChange={(lines) => {
                    onChange(requestLinesOf(lines, request.headers));
                }}
                onVariablesChange={onVariablesChange}
                title={labels(TABLE_TITLES[request.kind])}
                typed
            />
            <InheritedHeaders headers={inherited} />
        </div>
    );
}
