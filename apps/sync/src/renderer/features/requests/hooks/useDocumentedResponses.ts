import { exampleResource, itemPartsOf, openFolderTab } from '@mandor/collections';
import { useFolderChain } from '@mandor/env';
import {
    itemParentOf,
    statusMatches,
    type HttpResponse,
    type ResponseExample,
} from '@mandor/schema';
import { fireAndForget, originName, useResourceSection } from '@mandor/shell';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import type {
    DocumentedGroup,
    DocumentedResponses,
    DocumentedRow,
} from '../../../response/documented/documented-responses.js';
import { comparedWith } from '../lib/compared-with.js';
import { inheritedGroups, ownRows } from '../lib/documented-rows.js';
import { openExample } from '../lib/open-example.js';
import { setResponseAside } from '../lib/set-response-aside.js';
import { requestsStore } from '../requests-store.js';
import { useWriteOwn } from './useWriteOwn.js';

const NONE: readonly ResponseExample[] = [];

/**
 * The inherited row in sight: the one picked, else the first that stands for the answer that
 * came, else the first that counts.
 */
function rowInSight(
    groups: readonly DocumentedGroup[],
    picked: string,
    status: number | undefined,
): { level: string; row: DocumentedRow } | undefined {
    const rows = groups.flatMap((group) => group.rows.map((row) => ({ level: group.name, row })));
    const counting = rows.filter(({ row }) => !row.off);
    const came = counting.find(
        ({ row }) => status !== undefined && statusMatches(row.example.status, status),
    );

    return rows.find(({ row }) => row.key === picked) ?? came ?? counting[0] ?? rows[0];
}

/**
 * The inherited response in sight, set against the answer that came when that answer stands for
 * it.
 */
function useShownResponse(
    resource: string,
    groups: readonly DocumentedGroup[],
    picked: string,
    response: HttpResponse | undefined,
): DocumentedResponses['shown'] {
    const { accept } = useWriteOwn(resource);
    const shown = rowInSight(groups, picked, response?.status);

    // Set aside, it does not count here: there is nothing to set the answer against.
    if (shown === undefined || response === undefined || shown.row.off) {
        return shown;
    }

    const compared = comparedWith(shown.row, response);

    if (compared === undefined) {
        return shown;
    }

    const onAccept = (): void => {
        accept(resource, shown.row.example, response);
    };

    return { ...shown, compared: { ...compared, onAccept } };
}

/**
 * What a request says of the responses it may get, its own and those of the levels above it.
 * Nothing while no level hands one down: then its own are only the examples of the tree.
 */
export function useDocumentedResponses(
    resource: string,
    response: HttpResponse | undefined,
): DocumentedResponses | undefined {
    // Read, never loaded: the panel this half stands beside is who reads the request.
    const request = useStore(requestsStore, (state) => state.requests[resource]);
    const parts = itemPartsOf(resource);
    const chain = useFolderChain(parts?.workspaceId ?? null, itemParentOf(parts?.path ?? null));
    const examples = request?.examples ?? NONE;
    const notInheritedResponses = request?.notInheritedResponses;
    const groups = useMemo(
        () => inheritedGroups(chain, { examples, notInheritedResponses }),
        [chain, examples, notInheritedResponses],
    );
    const own = useMemo(() => ownRows(examples), [examples]);
    const [picked, pick] = useResourceSection(resource, '', 'documented-response');
    const shown = useShownResponse(resource, groups, picked, response);
    const { told, write } = useWriteOwn(resource);

    if (parts === null || groups.length === 0) {
        return undefined;
    }

    const { path, workspaceId } = parts;

    return {
        groups,
        modelKey: `${resource}#documented`,
        onOpenLevel: (level) => {
            openFolderTab(workspaceId, level, 'responses');
        },
        onOpenOwn: (key) => {
            openExample(exampleResource(originName(), workspaceId, path, key), {
                beside: false,
                preview: true,
            });
        },
        onSelect: pick,
        onSetAside: (status, off) => {
            fireAndForget(setResponseAside(resource, status, off).then(told));
        },
        onWriteOwn: write,
        own,
        shown,
    };
}
