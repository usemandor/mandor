import { graphqlDiagnostics } from '@mandor/graphql';
import { followCaret, withGraphqlQuery } from '@mandor/graphql-editor';
import { useMessages } from '@mandor/i18n';
import type { GraphqlBlock } from '@mandor/schema';
import type { CodeEditorHandle, EditorOptions } from '@mandor/ui';
import type { Ref } from 'react';

import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';

/** A collection has no server to ask, so the text is checked for its syntax alone. */
const OPTIONS: EditorOptions = { check: graphqlDiagnostics(null) };

type OperationQueryPartProps = {
    block: GraphqlBlock;
    onChange: (block: GraphqlBlock) => void;
    ref: Ref<CodeEditorHandle>;
    resource: string;
    writing: boolean;
};

/** The document of the operation. While written, the one the caret is in is the one that runs. */
export function OperationQueryPart({
    block,
    onChange,
    ref,
    resource,
    writing,
}: OperationQueryPartProps) {
    const graphql = useMessages('graphql');

    function onCaretMove({ offset, value }: { offset: number; value: string }): void {
        const next = followCaret(block, value, offset);

        if (writing && next !== block) {
            onChange(next);
        }
    }

    function onWrite(query: string): void {
        onChange(withGraphqlQuery(block, query));
    }

    return (
        <SheetCode
            label={graphql('query')}
            language="graphql"
            modelKey={`operation-query-${resource}`}
            onCaretMove={onCaretMove}
            onChange={writing ? onWrite : undefined}
            options={OPTIONS}
            ref={ref}
            value={block.query}
        />
    );
}
