import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import {
    EmptyState,
    Tabs,
    TabsList,
    TabsPanel,
    TabsStrip,
    TabsTab,
    useRemembered,
} from '@mandor/ui';

import { sentGraphqlOf } from '../../lib/sent-graphql.js';
import { HistorySentBody } from './HistorySentBody.js';
import { HistorySentHeaders } from './HistorySentHeaders.js';
import { HistorySentText } from './HistorySentText.js';
import { HistorySideName } from './HistorySideName.js';

type HistoryGraphqlSentProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** What a GraphQL send carried: its query, its variables and its headers. */
export function HistoryGraphqlSent({ request, resource }: HistoryGraphqlSentProps) {
    const labels = useMessages('history');
    const requests = useMessages('requests');
    const graphql = useMessages('graphql');
    const [section, setSection] = useRemembered('history-graphql-section', 'query');
    const sent = sentGraphqlOf(request.body);

    return (
        <Tabs name="history-graphql" onValueChange={setSection} value={section}>
            <TabsStrip>
                <HistorySideName>{labels('requestSide')}</HistorySideName>
                <TabsList label={labels('requestSections')}>
                    <TabsTab
                        filled={request.body !== null}
                        label={graphql('query')}
                        value="query"
                    />
                    <TabsTab
                        filled={sent !== null && sent.variables !== null}
                        label={graphql('variables')}
                        value="variables"
                    />
                    <TabsTab
                        filled={request.headers.length > 0}
                        label={requests('headers')}
                        value="headers"
                    />
                </TabsList>
            </TabsStrip>
            <TabsPanel value="query">
                <HistoryGraphqlQuery request={request} resource={resource} />
            </TabsPanel>
            <TabsPanel value="variables">
                <HistoryGraphqlVariables resource={resource} variables={sent?.variables ?? null} />
            </TabsPanel>
            <TabsPanel value="headers">
                <HistorySentHeaders headers={request.headers} />
            </TabsPanel>
        </Tabs>
    );
}

type HistoryGraphqlQueryProps = {
    request: HistoryEntry['request'];
    resource: string;
};

/** The query that was asked; a body that cannot be read apart is shown as it went. */
function HistoryGraphqlQuery({ request, resource }: HistoryGraphqlQueryProps) {
    const graphql = useMessages('graphql');
    const sent = sentGraphqlOf(request.body);

    if (sent === null) {
        return <HistorySentBody request={request} resource={resource} />;
    }

    return (
        <HistorySentText
            label={graphql('query')}
            language="graphql"
            modelKey={`history-query-${resource}`}
            text={sent.query}
        />
    );
}

type HistoryGraphqlVariablesProps = {
    resource: string;
    variables: string | null;
};

/** The variables of the query, or that it carried none. */
function HistoryGraphqlVariables({ resource, variables }: HistoryGraphqlVariablesProps) {
    const labels = useMessages('history');
    const graphql = useMessages('graphql');

    if (variables === null) {
        return (
            <EmptyState
                description={labels('noVariables')}
                icon="braces"
                title={labels('noVariablesTitle')}
            />
        );
    }

    return (
        <HistorySentText
            label={graphql('variables')}
            language="json"
            modelKey={`history-variables-${resource}`}
            text={variables}
        />
    );
}
