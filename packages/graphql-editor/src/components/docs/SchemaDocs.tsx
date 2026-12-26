import { typeDocsOf } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import type { GraphQLSchema } from 'graphql';
import { useMemo, type PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import { livePagesOf, type DocsPage } from '../../lib/live-pages-of.js';
import { trailNameOf } from '../../lib/trail-name-of.js';
import { GraphqlSchemaStatus } from '../editor/GraphqlSchemaStatus.js';
import { DocsEmpty } from './DocsEmpty.js';
import { DocsRoot } from './DocsRoot.js';
import { DocsSearch } from './DocsSearch.js';
import { FieldDocsView } from './FieldDocsView.js';
import { SchemaDocsHead } from './SchemaDocsHead.js';
import { TypeDocsView } from './TypeDocsView.js';

/**
 * The documentation explorer of GraphiQL, beside the editors: the way back over the pages, the
 * search on the root and on a type, the page on screen and, at its foot, when the schema came and
 * the way to ask for it again. Without a schema it waits the way Postman's explorer does, with
 * the ways to one: asking the server, and what the app writes inside.
 *
 * The pages opened are kept by the editor and checked against the schema on screen: a schema
 * fetched anew that lost a type or a field takes the reader back to the last page that lives.
 */
export function SchemaDocs({ children }: PropsWithChildren) {
    const labels = useMessages('graphql');
    const { docs, view } = useGraphqlEditor();
    const { schema } = view;
    const pages = useMemo(
        () => (schema === null ? [] : livePagesOf(schema, docs.stack)),
        [docs.stack, schema],
    );
    /** The search and the page drawn anew on every step: what they showed starts over. */
    const step = trailNameOf(pages);

    return (
        <section
            aria-label={labels('docs')}
            className="flex h-full min-h-0 min-w-0 flex-col"
            data-part="schema-docs"
        >
            <DocsEmpty>{children}</DocsEmpty>
            <DocsReader key={step} pages={pages} schema={schema} />
        </section>
    );
}

type DocsReaderProps = { pages: readonly DocsPage[]; schema: GraphQLSchema | null };

/**
 * Where the reader is, the page on screen and the foot, once there is a schema to read. Without
 * one there is nothing to name or search, and the whole height is the empty state's.
 */
function DocsReader({ pages, schema }: DocsReaderProps) {
    const page = pages.at(-1);

    if (schema === null) {
        return null;
    }

    return (
        <>
            <SchemaDocsHead pages={pages}>
                <DocsSearchOf page={page} schema={schema} />
            </SchemaDocsHead>
            <DocsPageOf page={page} schema={schema} />
            <div
                className="flex h-section shrink-0 items-center border-t border-border-subtle px-pad-panel"
                data-part="schema-docs-foot"
            >
                <GraphqlSchemaStatus />
            </div>
        </>
    );
}

type DocsPageOfProps = { page: DocsPage | undefined; schema: GraphQLSchema };

/** The search, on the root and on the page of a type; a field has nothing under it to search. */
function DocsSearchOf({ page, schema }: DocsPageOfProps) {
    if (page?.field !== undefined) {
        return null;
    }

    return <DocsSearch current={page?.type} schema={schema} />;
}

function DocsPageOf({ page, schema }: DocsPageOfProps) {
    const type = page === undefined ? undefined : typeDocsOf(schema, page.type);
    const field = type?.fields.find(({ name }) => name === page?.field);

    if (type === undefined) {
        return <DocsRoot schema={schema} />;
    }

    if (field === undefined) {
        return <TypeDocsView docs={type} />;
    }

    return <FieldDocsView field={field} />;
}
