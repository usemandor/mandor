import { Button, useRemembered } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import { trailNameOf } from '../../lib/trail-name-of.js';
import { DocsEntryList } from './DocsEntryList.js';

type DocsDeprecatedProps = PropsWithChildren<{
    count: number;
    /** What the button says while they are hidden: «Show deprecated fields». */
    show: string;
    title: string;
}>;

/**
 * What a type no longer recommends, kept out of the way behind a button as GraphiQL does: what
 * is listed first is what a query should use.
 */
export function DocsDeprecated({ children, count, show, title }: DocsDeprecatedProps) {
    const { docs } = useGraphqlEditor();
    /** Shown on demand, for the page it was asked on: the next page starts hidden again. */
    const [shown, setShown] = useRemembered(
        `docs-deprecated:${trailNameOf(docs.stack)}:${title}`,
        false,
    );

    if (count === 0) {
        return null;
    }

    if (!shown) {
        return (
            <Button
                className="self-start"
                onClick={() => {
                    setShown(true);
                }}
                size="sm"
            >
                {show}
            </Button>
        );
    }

    return (
        <DocsEntryList count={count} title={title}>
            {children}
        </DocsEntryList>
    );
}
