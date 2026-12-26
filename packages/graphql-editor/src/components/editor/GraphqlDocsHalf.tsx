import { SplitHalf } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';

/**
 * The half of the split the documentation stands in, written after the editors. Closed, it is not
 * drawn at all: the editors take the whole pane, without being drawn anew.
 */
export function GraphqlDocsHalf({ children }: PropsWithChildren) {
    const { docs } = useGraphqlEditor();

    if (!docs.open) {
        return null;
    }

    return <SplitHalf>{children}</SplitHalf>;
}
