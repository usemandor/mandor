import { useMessages } from '@mandor/i18n';
import { TabsTab } from '@mandor/ui';

import type { ExampleSendTab } from './ExampleResponse.js';
import { ExampleDiffMark } from './ExampleDiffMark.js';

type ExampleDiffTabProps = {
    /** Whether what the example expects could be set against what came back. */
    known: boolean;
    send: ExampleSendTab | undefined;
};

/** The Differences tab of the strip, which only an example a request can send has. */
export function ExampleDiffTab({ known, send }: ExampleDiffTabProps) {
    const labels = useMessages('requests');

    if (send === undefined) {
        return null;
    }

    return (
        <TabsTab
            filled={send.comparison?.count === 0 && known}
            label={labels('exampleDiff')}
            value="diff"
        >
            <ExampleDiffMark comparison={send.comparison} entry={send.entry} />
        </TabsTab>
    );
}
