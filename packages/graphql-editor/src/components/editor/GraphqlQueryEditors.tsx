import { graphqlDiagnostics, graphqlSuggestions, writtenVariables } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import { useSplit } from '@mandor/shell';
import {
    CodeEditor,
    Collapsible,
    CollapsibleHeader,
    SplitHalf,
    SplitPane,
    type EditorVariables,
    useRemembered,
} from '@mandor/ui';
import { useMemo } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import { followCaret } from '../../lib/follow-caret.js';
import { withGraphqlQuery } from '../../lib/with-graphql-query.js';
import { GraphqlVariablesHalf } from './GraphqlVariablesHalf.js';

/** A query is longer than its variables. */
const GRAPHQL_SPLIT = 65;

type GraphqlQueryEditorsProps = {
    /** Whether the query takes the caret as it opens. */
    focusQuery?: boolean | undefined;
    /** What the editor of the variables reads of the `{{var}}` written in it. */
    variables: EditorVariables;
};

/**
 * The query over its variables, as Postman and GraphiQL lay them out: the variables fold into a
 * band under the query while nothing is written in them, and open where values were written. The
 * buttons are not here: the rail of the operation stands beside all of it.
 */
export function GraphqlQueryEditors({ focusQuery = false, variables }: GraphqlQueryEditorsProps) {
    const labels = useMessages('graphql');
    const { block } = useGraphqlEditor();
    const [split, setSplit] = useSplit('graphql', GRAPHQL_SPLIT);
    /** How the variables start is read once, from what the block holds; then the person decides. */
    const [open, setOpen] = useRemembered('variables-open', block.variables.trim() !== '');

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="graphql-query-editors">
            <SplitPane
                className="min-h-0 flex-1"
                collapsed={!open}
                direction="column"
                initial={GRAPHQL_SPLIT}
                label={labels('split')}
                onValueChange={setSplit}
                value={split}
            >
                <SplitHalf>
                    <div className="h-full min-h-0 min-w-0" data-part="graphql-query-text">
                        <QueryEditor focusOnMount={focusQuery} />
                    </div>
                </SplitHalf>
                <GraphqlVariablesHalf onOpenChange={setOpen} open={open} variables={variables} />
            </SplitPane>
            <VariablesFolded onOpenChange={setOpen} open={open} />
        </div>
    );
}

/**
 * The query. With a schema it is checked against it and suggests from it; without one it is only
 * checked for syntax. The operation that runs is the one the caret last went into, as in GraphiQL.
 */
function QueryEditor({ focusOnMount }: { focusOnMount: boolean }) {
    const labels = useMessages('graphql');
    const { block, modelKey, view, onChange } = useGraphqlEditor();
    /** The editor compares these by identity: a new object each render would rebuild its providers. */
    const options = useMemo(
        () => ({
            check: graphqlDiagnostics(view.schema),
            focusOnMount,
            wordWrap: 'on' as const,
            ...(view.schema === null ? {} : { suggest: graphqlSuggestions(view.schema) }),
        }),
        [focusOnMount, view.schema],
    );

    return (
        <CodeEditor
            labels={{ editor: labels('query') }}
            language="graphql"
            modelKey={`${modelKey}-graphql-query`}
            onCaretMove={({ offset, value }) => {
                const next = followCaret(block, value, offset);

                if (next !== block) {
                    onChange(next);
                }
            }}
            onValueChange={(query) => {
                onChange(withGraphqlQuery(block, query));
            }}
            options={options}
            value={block.query}
        />
    );
}

type VariablesFoldedProps = { open: boolean; onOpenChange: (open: boolean) => void };

/**
 * The variables folded into their band under the query, one click from opening. Once something is
 * written in them the band says how many, so folding them does not hide that they are there.
 */
function VariablesFolded({ onOpenChange, open }: VariablesFoldedProps) {
    const labels = useMessages('graphql');
    const { block } = useGraphqlEditor();

    if (open) {
        return null;
    }

    const count = writtenVariables(block.variables);

    return (
        <div className="border-t border-border-subtle" data-part="graphql-variables-folded">
            <Collapsible onOpenChange={onOpenChange} open={false}>
                <CollapsibleHeader
                    title={count === 0 ? labels('variables') : labels('variablesCount', { count })}
                />
            </Collapsible>
        </div>
    );
}
