import { namedResponses } from '@mandor/schema';

import type { InteropDocument, InteropSharedResponse } from '../ir/interop-document.js';
import type { WorkspaceData, WorkspaceFolderNode, WorkspaceResponse } from './workspace-data.js';

/** The names of the shared responses the requests under a level call. */
function calledUnder({ items, folders }: Pick<WorkspaceFolderNode, 'items' | 'folders'>): string[] {
    return [...items.flatMap(namedResponses), ...folders.flatMap(calledUnder)];
}

/** A delivery of part of the workspace takes the shared responses that part calls, and no other. */
export function withReachedResponses(data: WorkspaceData): WorkspaceData {
    const { responses } = data;

    if (responses === undefined) {
        return data;
    }

    const called = new Set(data.collections.flatMap(calledUnder));

    return { ...data, responses: responses.filter(({ name }) => called.has(name)) };
}

function asDocumented(response: WorkspaceResponse): InteropSharedResponse {
    const documented: WorkspaceResponse = { ...response };

    delete documented.origin;
    delete documented.folder;

    return documented;
}

/** The shared responses a format with a place for them writes under their names. */
export function documentResponsesOf({
    responses = [],
}: WorkspaceData): Pick<InteropDocument, 'responses'> {
    return responses.length === 0 ? {} : { responses: responses.map(asDocumented) };
}
