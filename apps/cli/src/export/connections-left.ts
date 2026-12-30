import {
    besideKindOf,
    type InteropFormat,
    type InteropScope,
    type WorkspaceData,
    workspaceOutline,
} from '@mandor/interop-core';

import { NAMES_PER_REASON } from './export-report.js';

/** The connections a collection left behind, by name: the first ones and how many more. */
export type LeftConnections = { names: string[]; more?: number };

type Leaving = {
    format: InteropFormat;
    scope: InteropScope;
    /** The connections asked for by name: naming any is choosing which go. */
    named: readonly string[];
    data: WorkspaceData;
};

/**
 * The connections of the workspace that a collection did not take, for a format with a place for
 * them: the app leaves them unmarked too, and the document comes out without their servers.
 */
export function connectionsLeftOut({
    format,
    scope,
    named,
    data,
}: Leaving): LeftConnections | undefined {
    const takes = format.beside?.includes('connection') === true;

    if (scope !== 'collection' || !takes || named.length > 0) {
        return undefined;
    }

    const names = workspaceOutline(data, format.unwritten, format.unkept)
        .filter(({ kind, reason }) => besideKindOf(kind) === 'connection' && reason === undefined)
        .map(({ label }) => label);
    const more = names.length - NAMES_PER_REASON;

    if (names.length === 0) {
        return undefined;
    }

    return more > 0 ? { names: names.slice(0, NAMES_PER_REASON), more } : { names };
}
