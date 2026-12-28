import { exampleResource, itemPartsOf, openFolderTab } from '@mandor/collections';
import { useFolderChain } from '@mandor/env';
import { itemParentOf, type ResponseExample } from '@mandor/schema';
import { fireAndForget, originName, useFailureToast, useResourceSection } from '@mandor/shell';
import { useMemo } from 'react';

import type {
    DocumentedGroup,
    DocumentedResponses,
} from '../../../response/documented/documented-responses.js';
import { addExample } from '../lib/add-example.js';
import { inheritedGroups, ownRows } from '../lib/documented-rows.js';
import { openExample } from '../lib/open-example.js';
import { setResponseAside } from '../lib/set-response-aside.js';
import { useRequest } from './useRequest.js';

const NONE: readonly ResponseExample[] = [];

/** The inherited row in sight: the one picked, else the first that counts. */
function shownOf(groups: readonly DocumentedGroup[], picked: string): DocumentedResponses['shown'] {
    const rows = groups.flatMap((group) => group.rows.map((row) => ({ level: group.name, row })));

    return (
        rows.find(({ row }) => row.key === picked) ?? rows.find(({ row }) => !row.off) ?? rows[0]
    );
}

/**
 * What a request says of the responses it may get, its own and those of the levels above it.
 * Nothing while no level hands one down: then its own are only the examples of the tree.
 */
export function useDocumentedResponses(resource: string): DocumentedResponses | undefined {
    const request = useRequest(resource);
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
    const tell = useFailureToast();

    if (parts === null || groups.length === 0) {
        return undefined;
    }

    const { path, workspaceId } = parts;

    function told(code: Parameters<typeof tell>[0] | null): void {
        if (code !== null) {
            tell(code);
        }
    }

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
        onWriteOwn: (example) => {
            fireAndForget(
                addExample(resource, example).then(({ code }) => {
                    told(code);
                }),
            );
        },
        own,
        shown: shownOf(groups, picked),
    };
}
