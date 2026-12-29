import { useItem, useItemName } from '@mandor/collections';
import { declaredVariablesOf, runOperationKind } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import type { GraphqlBlock, OperationItem } from '@mandor/schema';
import { useRecalledSection } from '@mandor/shell';
import { TabsList, TabsPanel, TabsTab, type CodeEditorHandle } from '@mandor/ui';
import { useRef } from 'react';

import { SheetConnections } from '../../../../sheet/components/connections/SheetConnections.js';
import { Sheet } from '../../../../sheet/components/page/Sheet.js';
import { SheetHeader } from '../../../../sheet/components/page/SheetHeader.js';
import { SheetLead } from '../../../../sheet/components/page/SheetLead.js';
import { SheetPage } from '../../../../sheet/components/page/SheetPage.js';
import { SheetTitle } from '../../../../sheet/components/page/SheetTitle.js';
import { DescriptionPart } from '../../../../sheet/components/parts/DescriptionPart.js';
import { DescriptionTab } from '../../../../sheet/components/parts/DescriptionTab.js';
import { SheetFormat } from '../../../../sheet/components/parts/SheetFormat.js';
import { SheetParts } from '../../../../sheet/components/parts/SheetParts.js';
import { SheetStrip } from '../../../../sheet/components/parts/SheetStrip.js';
import { SheetRail } from '../../../../sheet/components/rail/SheetRail.js';
import { useHeldRoom } from '../../../../sheet/hooks/useHeldRoom.js';
import { useSheetMode } from '../../../../sheet/hooks/useSheetMode.js';
import { linesOf } from '../../../../sheet/lib/lines-of.js';
import { splitDescription } from '../../../../sheet/lib/split-description.js';
import { useOperation } from '../../hooks/useOperation.js';
import { useOperationEdit } from '../../hooks/useOperationEdit.js';
import { OperationQueryPart } from './OperationQueryPart.js';
import { OperationRail } from './OperationRail.js';
import { OperationVariablesPart } from './OperationVariablesPart.js';

/** The sheet of an operation no connection has taken. */
export function OperationSheet() {
    const { resource } = useItem();
    const operation = useOperation(resource);

    if (operation === undefined) {
        return null;
    }

    return <Page key={resource} operation={operation} resource={resource} />;
}

/** The operation as a document: read, or written in the same places. */
function Page({ operation, resource }: { operation: OperationItem; resource: string }) {
    const name = useItemName(resource) ?? operation.name;
    const block = operation.graphql;
    const { writing, keep, toggle } = useSheetMode(resource, block.query.trim() === '');
    const edit = useOperationEdit(resource, operation, keep);
    const editor = useRef<CodeEditorHandle>(null);
    const description = operation.description ?? '';
    const { lead, rest } = splitDescription(description);
    const variables = declaredVariablesOf(block.query, block.operationName, block.variables);
    const described = writing || rest !== '';
    const declared = writing || variables.length > 0;
    const shown: Readonly<Record<string, boolean>> = {
        description: described,
        query: true,
        variables: declared,
    };
    const { section, pick } = useRecalledSection(
        { resource, kind: 'operation', strip: 'sheet' },
        (wanted = '') => (shown[wanted] === true ? wanted : 'query'),
    );
    const room = useHeldRoom(writing, { lines: linesOf(block.query), rows: variables.length });

    function onBlock(graphql: GraphqlBlock): void {
        edit({ graphql });
    }

    return (
        <Sheet name={name}>
            <SheetPage>
                <SheetHeader kind="operation">
                    <SheetTitle name={name} resource={resource} writing={writing} />
                </SheetHeader>
                <SheetLead text={lead} />
                <SheetParts {...room} onValueChange={pick} value={section} writing={writing}>
                    <SheetStrip>
                        <Sections
                            declared={declared}
                            described={described}
                            filled={variables.length > 0}
                        />
                        <Format block={block} shown={section === 'query' && !writing} />
                    </SheetStrip>
                    <TabsPanel value="description">
                        <DescriptionPart
                            modelKey={`operation-description-${resource}`}
                            onChange={(next) => {
                                edit({ description: next === '' ? undefined : next });
                            }}
                            rest={rest}
                            value={description}
                            writing={writing}
                        />
                    </TabsPanel>
                    <TabsPanel value="variables">
                        <OperationVariablesPart
                            block={block}
                            declared={variables}
                            onChange={onBlock}
                            ref={editor}
                            resource={resource}
                            writing={writing}
                        />
                    </TabsPanel>
                    <TabsPanel value="query">
                        <OperationQueryPart
                            block={block}
                            onChange={onBlock}
                            ref={editor}
                            resource={resource}
                            writing={writing}
                        />
                    </TabsPanel>
                </SheetParts>
                <SheetConnections kind="operation" name={name} />
            </SheetPage>
            <SheetRail onToggle={toggle} writing={writing}>
                <OperationRail
                    block={block}
                    editor={editor}
                    onChange={onBlock}
                    section={section}
                    writing={writing}
                />
            </SheetRail>
        </Sheet>
    );
}

type SectionsProps = { declared: boolean; described: boolean; filled: boolean };

function Sections({ declared, described, filled }: SectionsProps) {
    const sheet = useMessages('sheet');

    return (
        <TabsList label={sheet('sections')}>
            <DescriptionTab shown={described} />
            <VariablesTab filled={filled} shown={declared} />
            <TabsTab label={sheet('operation')} value="query" />
        </TabsList>
    );
}

/** The variables of the operation, marked when it declares some. */
function VariablesTab({ filled, shown }: { filled: boolean; shown: boolean }) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return <TabsTab filled={filled} label={sheet('variables')} value="variables" />;
}

function Format({ block, shown }: { block: GraphqlBlock; shown: boolean }) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    return (
        <SheetFormat
            label={sheet(runOperationKind(block.query, block.operationName) ?? 'query')}
            text={block.query}
        />
    );
}
