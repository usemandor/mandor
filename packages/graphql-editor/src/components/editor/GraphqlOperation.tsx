import type { GraphqlBlock } from '@mandor/schema';
import { SplitHalf, type EditorVariables } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { GraphqlSchemaAsk } from '../../lib/graphql-schema-view.js';
import { SchemaDocs } from '../docs/SchemaDocs.js';
import { GraphqlDocsHalf } from './GraphqlDocsHalf.js';
import { GraphqlDocsSplit } from './GraphqlDocsSplit.js';
import { GraphqlEditor } from './GraphqlEditor.js';
import { GraphqlQueryEditors } from './GraphqlQueryEditors.js';
import { GraphqlRail } from './GraphqlRail.js';

type GraphqlOperationProps = PropsWithChildren<{
    block: GraphqlBlock;
    /** Puts the caret in the query as it opens, for an operation just asked for. */
    focusQuery?: boolean | undefined;
    modelKey: string;
    schema: GraphqlSchemaAsk;
    /** What the editor of the variables reads of the `{{var}}` written in it. */
    variables: EditorVariables;
    onChange: (block: GraphqlBlock) => void;
}>;

/**
 * The operation as GraphiQL and Postman lay it out: the query over its variables, and the
 * documentation of the schema beside them, folded where there is a schema to write against, and
 * one rail of buttons on the edge opposite to it. What is written inside leads that rail: the
 * send, where the operation has one. Whoever holds the block decides where it is written: an operation of Async
 * composes it with this; a request of Sync writes the parts itself, for it puts a way to a schema
 * inside the documentation.
 */
export function GraphqlOperation({
    block,
    children,
    focusQuery,
    modelKey,
    onChange,
    schema,
    variables,
}: GraphqlOperationProps) {
    return (
        <GraphqlEditor block={block} modelKey={modelKey} onChange={onChange} schema={schema}>
            <GraphqlDocsSplit>
                <SplitHalf>
                    <GraphqlQueryEditors focusQuery={focusQuery} variables={variables} />
                </SplitHalf>
                <GraphqlDocsHalf>
                    <SchemaDocs />
                </GraphqlDocsHalf>
            </GraphqlDocsSplit>
            <GraphqlRail>{children}</GraphqlRail>
        </GraphqlEditor>
    );
}
