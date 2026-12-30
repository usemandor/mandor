import { useMessages } from '@mandor/i18n';
import { TabsTab } from '@mandor/ui';

import type { ExampleReview } from '../../hooks/useExampleReview.js';
import type { ExampleComparison } from '../../lib/compare/compare-example.js';
import type { SendEntry } from '../../responses.slice.js';

import { ExampleDiffMark } from './ExampleDiffMark.js';

/** What a send of the example brought, and what a person does with it. */
export type ExampleSendTab = {
    /** How the answer of the last send differs from the example; `undefined` until one came. */
    comparison: ExampleComparison | undefined;
    /** Where the last send of the example stands. */
    entry: SendEntry;
    /** What a person does with the differences the last send showed. */
    review: ExampleReview;
};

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
