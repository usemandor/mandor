import { useRemembered } from '@mandor/ui';
import { useMemo } from 'react';

import type { GraphqlSchemaView } from '../lib/graphql-schema-view.js';
import type { DocsPage } from '../lib/live-pages-of.js';

/** The documentation beside the editor: whether it is open, and the pages read on the way. */
export type DocsTrail = {
    open: boolean;
    /** The pages read, the last one on screen; empty, the root of the schema. */
    stack: readonly DocsPage[];
    /** Goes back to the page read at that depth of the way: 0 is the root. */
    jump: (depth: number) => void;
    /** Opens the page of a field, read after the ones already on the way. */
    showField: (type: string, field: string) => void;
    /** Opens the page of a type, read after the ones already on the way. */
    showType: (type: string) => void;
    /** Opens or closes the documentation, where it was left. */
    toggle: () => void;
};

/** `open` is `null` until the first answer about the schema, or the person, decides it. */
type TrailState = { open: boolean | null; stack: readonly DocsPage[] };

const UNDECIDED: TrailState = { open: null, stack: [] };

/** The way with one more page at the end; the page already on screen is not read twice. */
function pushed(stack: readonly DocsPage[], page: DocsPage): readonly DocsPage[] {
    const top = stack.at(-1);

    return top?.type === page.type && top.field === page.field ? stack : [...stack, page];
}

/**
 * The documentation of one editor. It starts the way Postman starts its explorer: open where
 * there is no schema yet, on the ways to one, and folded where there is a schema to write
 * against. The first answer about the schema decides it once; from then on the person does. It
 * is the editor's: the pages read belong to the query being written, not to the window, and only
 * the tab keeps them while another one covers it.
 */
export function useDocsTrail(view: Pick<GraphqlSchemaView, 'schema' | 'state'>): DocsTrail {
    const [trail, setTrail] = useRemembered<TrailState>('docs-trail', UNDECIDED);

    if (trail.open === null && view.state !== 'loading') {
        setTrail({ ...trail, open: view.schema === null });
    }

    return useMemo(
        () => ({
            open: trail.open ?? false,
            stack: trail.stack,
            jump: (depth: number) => {
                setTrail((now) => ({ ...now, stack: now.stack.slice(0, depth) }));
            },
            showField: (type: string, field: string) => {
                setTrail((now) => ({ open: true, stack: pushed(now.stack, { type, field }) }));
            },
            showType: (type: string) => {
                setTrail((now) => ({ open: true, stack: pushed(now.stack, { type }) }));
            },
            toggle: () => {
                setTrail((now) => ({ ...now, open: now.open !== true }));
            },
        }),
        [setTrail, trail],
    );
}
