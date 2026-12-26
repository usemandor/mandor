import { prettyQuery } from '@mandor/graphql';
import { withGraphqlQuery } from '@mandor/graphql-editor';
import { useMessages, useOffReasons } from '@mandor/i18n';
import type { GraphqlBlock } from '@mandor/schema';
import { EditorRailButton, EditorRailRule, offWhenBlank, type CodeEditorHandle } from '@mandor/ui';
import type { ComponentType, RefObject } from 'react';

import { FormatButton } from '../../../../sheet/components/rail/FormatButton.js';

type ToolsProps = {
    block: GraphqlBlock;
    editor: RefObject<CodeEditorHandle | null>;
    onChange: (block: GraphqlBlock) => void;
};

/** What each written part offers in the rail; the description offers nothing. */
const TOOLS: Readonly<Record<string, ComponentType<ToolsProps> | undefined>> = {
    query: QueryTools,
    variables: VariablesTools,
};

type OperationRailProps = ToolsProps & { section: string; writing: boolean };

/** The buttons of the open part, under the one that leaves the writing. */
export function OperationRail({ section, writing, ...tools }: OperationRailProps) {
    const Tools = TOOLS[section];

    if (!writing || Tools === undefined) {
        return null;
    }

    return <Tools {...tools} />;
}

/** The layout of the document, which leaves alone one that does not parse. */
function QueryTools({ block, onChange }: ToolsProps) {
    const graphql = useMessages('graphql');
    const editorWords = useMessages('editor');

    return (
        <>
            <EditorRailRule />
            <EditorRailButton
                icon="format"
                label={graphql('beautify')}
                off={offWhenBlank(block.query, editorWords('formatOffBlank'))}
                onClick={() => {
                    const pretty = prettyQuery(block.query);

                    if (pretty !== null && pretty !== block.query) {
                        onChange(withGraphqlQuery(block, pretty));
                    }
                }}
            />
        </>
    );
}

function VariablesTools({ block, editor }: ToolsProps) {
    const off = useOffReasons();

    return (
        <>
            <EditorRailRule />
            <FormatButton editor={editor} off={offWhenBlank(block.variables, off.format)} />
        </>
    );
}
