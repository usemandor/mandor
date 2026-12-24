import { useItem, useItemName } from '@mandor/collections';
import { declaredVariablesOf, runOperationKind } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import type { OperationItem } from '@mandor/schema';
import { useResourceSection } from '@mandor/shell';
import { TabsList, TabsPanel, TabsTab } from '@mandor/ui';

import { SheetConnections } from '../../../../sheet/components/connections/SheetConnections.js';
import { Sheet } from '../../../../sheet/components/page/Sheet.js';
import { SheetHeader } from '../../../../sheet/components/page/SheetHeader.js';
import { SheetLead } from '../../../../sheet/components/page/SheetLead.js';
import { SheetPage } from '../../../../sheet/components/page/SheetPage.js';
import { DescriptionTab } from '../../../../sheet/components/parts/DescriptionTab.js';
import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';
import { SheetDescription } from '../../../../sheet/components/parts/SheetDescription.js';
import { SheetFormat } from '../../../../sheet/components/parts/SheetFormat.js';
import { SheetParts } from '../../../../sheet/components/parts/SheetParts.js';
import { SheetStrip } from '../../../../sheet/components/parts/SheetStrip.js';
import { SheetVariables } from '../../../../sheet/components/parts/SheetVariables.js';
import { linesOf } from '../../../../sheet/lib/lines-of.js';
import { splitDescription } from '../../../../sheet/lib/split-description.js';
import { useOperation } from '../../hooks/useOperation.js';

/** The sheet of an operation no connection has taken. */
export function OperationSheet() {
    const { resource } = useItem();
    const operation = useOperation(resource);

    if (operation === undefined) {
        return null;
    }

    return <Reading operation={operation} resource={resource} />;
}

/** The operation as it is read: the parts it has something in, the last one open. */
function Reading({ operation, resource }: { operation: OperationItem; resource: string }) {
    const name = useItemName(resource) ?? operation.name;
    const { lead, rest } = splitDescription(operation.description ?? '');
    const { operationName, query, variables: written } = operation.graphql;
    const variables = declaredVariablesOf(query, operationName, written);
    const [chosen, choose] = useResourceSection(resource, 'query', 'sheet');
    const described = rest !== '';
    const declared = variables.length > 0;
    const shown: Readonly<Record<string, boolean>> = {
        description: described,
        query: true,
        variables: declared,
    };
    const section = shown[chosen] === true ? chosen : 'query';

    return (
        <Sheet name={name}>
            <SheetPage>
                <SheetHeader kind="operation" name={name} />
                <SheetLead text={lead} />
                <SheetParts
                    lines={linesOf(query)}
                    onValueChange={choose}
                    rows={variables.length}
                    value={section}
                >
                    <SheetStrip>
                        <Sections count={variables.length} described={described} />
                        <Format operation={operation} shown={section === 'query'} />
                    </SheetStrip>
                    <TabsPanel value="description">
                        <SheetDescription text={rest} />
                    </TabsPanel>
                    <TabsPanel value="variables">
                        <SheetVariables variables={variables} />
                    </TabsPanel>
                    <TabsPanel value="query">
                        <SheetCode
                            language="graphql"
                            modelKey={`operation-query-${resource}`}
                            value={query}
                        />
                    </TabsPanel>
                </SheetParts>
                <SheetConnections kind="operation" name={name} />
            </SheetPage>
        </Sheet>
    );
}

function Sections({ count, described }: { count: number; described: boolean }) {
    const sheet = useMessages('sheet');

    return (
        <TabsList label={sheet('sections')}>
            <DescriptionTab shown={described} />
            <VariablesTab count={count} />
            <TabsTab label={sheet('operation')} value="query" />
        </TabsList>
    );
}

/** The variables the operation declares, and how many; nothing when it declares none. */
function VariablesTab({ count }: { count: number }) {
    const sheet = useMessages('sheet');

    if (count === 0) {
        return null;
    }

    return <TabsTab count={count} label={sheet('variables')} value="variables" />;
}

function Format({ operation, shown }: { operation: OperationItem; shown: boolean }) {
    const sheet = useMessages('sheet');

    if (!shown) {
        return null;
    }

    const { operationName, query } = operation.graphql;

    return (
        <SheetFormat
            label={sheet(runOperationKind(query, operationName) ?? 'query')}
            text={query}
        />
    );
}
