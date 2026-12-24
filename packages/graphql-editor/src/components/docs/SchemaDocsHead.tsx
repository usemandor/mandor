import { useMessages } from '@mandor/i18n';
import type { PropsWithChildren } from 'react';

import type { DocsPage } from '../../lib/live-pages-of.js';
import { DocsTrailBar } from './DocsTrailBar.js';

type SchemaDocsHeadProps = PropsWithChildren<{ pages: readonly DocsPage[] }>;

/**
 * The top of the documentation: where the reader is, its name at the root, and the search written
 * inside. Both share a line in a panel wide enough for them and take one each in a narrower one; a
 * page with nothing to search gives the whole line to the way back.
 */
export function SchemaDocsHead({ children, pages }: SchemaDocsHeadProps) {
    return (
        <div className="flex shrink-0 flex-wrap items-center" data-part="schema-docs-head">
            <div
                className="flex h-header max-w-full min-w-0 items-center px-pad-panel"
                data-part="schema-docs-place"
            >
                <DocsTrailBar pages={pages} />
                <DocsName shown={pages.length === 0} />
            </div>
            <div className="flex h-header min-w-0 grow basis-44 items-center px-pad-panel empty:hidden">
                {children}
            </div>
        </div>
    );
}

/** At the root there is no way to show yet: the documentation is named instead. */
function DocsName({ shown }: { shown: boolean }) {
    const labels = useMessages('graphql');

    if (!shown) {
        return null;
    }

    return (
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary">
            {labels('docs')}
        </span>
    );
}
