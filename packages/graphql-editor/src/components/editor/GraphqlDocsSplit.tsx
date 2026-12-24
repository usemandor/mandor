import { useMessages } from '@mandor/i18n';
import { useSplit } from '@mandor/shell';
import { SplitPane, useEditorRailSide } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';

/** The query opens on two thirds, beside the documentation or over it: it is what is written. */
const QUERY_SHARE = 65;

/** The narrowest pane read side by side: 260 px of query and 140 of documentation. */
const SIDE_BY_SIDE_ROOM = 400;

/**
 * The editors and the documentation of the schema: beside them, on the edge opposite to the rail
 * of buttons, or under them in a pane too narrow for both. Folded, the editors take the whole pane
 * and stay where they were in the tree, so they are not drawn anew; so does the documentation when
 * the rail changes sides.
 */
export function GraphqlDocsSplit({ children }: PropsWithChildren) {
    const labels = useMessages('graphql');
    const { docs } = useGraphqlEditor();
    const [split, setSplit] = useSplit('graphql-query-docs', QUERY_SHARE);
    const { barEdge } = useEditorRailSide();

    return (
        <SplitPane
            className="h-full min-h-0 min-w-0 flex-1"
            collapsed={!docs.open}
            direction="fit"
            initial={QUERY_SHARE}
            label={labels('docsSplit')}
            lead={barEdge}
            onValueChange={setSplit}
            room={SIDE_BY_SIDE_ROOM}
            value={split}
        >
            {children}
        </SplitPane>
    );
}
