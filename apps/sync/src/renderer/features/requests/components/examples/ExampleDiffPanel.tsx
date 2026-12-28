import type { RequestExample } from '@mandor/schema';
import { TabsPanel } from '@mandor/ui';

import type { ExampleSendTab } from './ExampleResponse.js';
import { ExampleDiff } from './ExampleDiff.js';

type ExampleDiffPanelProps = {
    example: RequestExample;
    send: ExampleSendTab | undefined;
};

/** What the Differences tab holds, which only an example a request can send has. */
export function ExampleDiffPanel({ example, send }: ExampleDiffPanelProps) {
    if (send === undefined) {
        return null;
    }

    return (
        <TabsPanel value="diff">
            <ExampleDiff
                comparison={send.comparison}
                entry={send.entry}
                example={example}
                onAccept={send.review.accept}
            />
        </TabsPanel>
    );
}
