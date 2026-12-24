import { prettyQuery } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import { EditorRail, EditorRailButton, offWhenBlank } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import { withGraphqlQuery } from '../../lib/with-graphql-query.js';

/**
 * The buttons of the operation, in one rail the height of the query and its variables: what its
 * owner writes inside goes first, the way the send of an operation of Realtime does; then the
 * tool that lays the query out the way GraphiQL's prettify does, which leaves alone a query that
 * does not parse, since the editor already marks where it breaks; and last the documentation of
 * the schema, which is lit while it is open and opens on the edge opposite to the rail.
 */
export function GraphqlRail({ children }: PropsWithChildren) {
    const labels = useMessages('graphql');
    const editorWords = useMessages('editor');
    const { block, docs, onChange } = useGraphqlEditor();

    return (
        <EditorRail label={editorWords('rail')}>
            {children}
            <EditorRailButton
                icon="format"
                label={labels('beautify')}
                off={offWhenBlank(block.query, editorWords('formatOffBlank'))}
                onClick={() => {
                    const pretty = prettyQuery(block.query);

                    if (pretty !== null && pretty !== block.query) {
                        onChange(withGraphqlQuery(block, pretty));
                    }
                }}
            />
            <EditorRailButton
                active={docs.open}
                icon="docs"
                label={labels('docs')}
                onClick={docs.toggle}
            />
        </EditorRail>
    );
}
