import { useMessages } from '@mandor/i18n';
import type { HttpResponse } from '@mandor/schema';
import { Tabs, TabsList, TabsPanel, TabsStrip, TabsTab, useRemembered } from '@mandor/ui';

import { GraphqlErrorList } from '../../../../response/GraphqlErrorList.js';
import { CookiesTab } from '../../../../response/CookiesTab.js';
import { answeredOverHttp } from '../../../../response/lib/answered-over-http.js';
import { ResponseBody } from '../../../../response/ResponseBody.js';
import { ResponseCookies } from '../../../../response/ResponseCookies.js';
import { ResponseHeaders } from '../../../../response/ResponseHeaders.js';
import { HistorySideName } from './HistorySideName.js';

type HistoryAnswerProps = {
    resource: string;
    response: HttpResponse | undefined;
};

/** The answer in the views of a live one; a send that never got one has nothing here. */
export function HistoryAnswer({ resource, response }: HistoryAnswerProps) {
    const labels = useMessages('history');
    const requests = useMessages('requests');
    const [chosen, setSection] = useRemembered('history-answer-section', 'body');

    if (response === undefined) {
        return null;
    }

    const section = chosen === 'cookies' && !answeredOverHttp(response) ? 'body' : chosen;

    return (
        <div className="min-h-0 flex-1" data-part="history-answer">
            <Tabs name="history-answer" onValueChange={setSection} value={section}>
                <TabsStrip>
                    <HistorySideName>{labels('responseSide')}</HistorySideName>
                    <TabsList label={requests('responseSections')}>
                        <TabsTab
                            filled={response.body !== null}
                            label={requests('body')}
                            value="body"
                        />
                        <CookiesTab response={response} />
                        <TabsTab
                            filled={response.headers.length > 0}
                            label={requests(answeredOverHttp(response) ? 'headers' : 'metadata')}
                            value="headers"
                        />
                    </TabsList>
                </TabsStrip>
                <HistoryGraphqlErrors errors={response.graphqlErrors} />
                <TabsPanel value="body">
                    <ResponseBody resource={resource} response={response} />
                </TabsPanel>
                <TabsPanel value="cookies">
                    <ResponseCookies cookies={response.cookies} />
                </TabsPanel>
                <TabsPanel value="headers">
                    <ResponseHeaders headers={response.headers} />
                </TabsPanel>
            </Tabs>
        </div>
    );
}

function HistoryGraphqlErrors({ errors }: { errors: HttpResponse['graphqlErrors'] }) {
    if (errors === undefined) {
        return null;
    }

    return <GraphqlErrorList errors={errors} />;
}
