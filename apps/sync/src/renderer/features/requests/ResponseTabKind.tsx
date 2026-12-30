import { responseTabTraits, type ItemUse } from '@mandor/models';
import { TabBody, TabIndicator, TabKind } from '@mandor/shell';

import { ResponsePanel } from './components/responses/ResponsePanel.js';
import { ResponseStatusCode } from './components/responses/ResponseStatusCode.js';

type ResponseTabKindProps = {
    onOpenItem: (use: ItemUse) => string | undefined;
    /** What a kind of item wears when its file writes no mark. */
    unwrittenMarks: Readonly<Record<string, string>>;
};

/**
 * A shared response opens in a tab of its own: the editor of an example on one side and the
 * requests that call it on the other. What is typed is saved as it is typed, as in a model.
 */
export function ResponseTabKind({ onOpenItem, unwrittenMarks }: ResponseTabKindProps) {
    return (
        <TabKind closable icon="response" id="response" {...responseTabTraits}>
            <TabIndicator>
                <ResponseStatusCode />
            </TabIndicator>
            <TabBody>
                <ResponsePanel onOpenItem={onOpenItem} unwrittenMarks={unwrittenMarks} />
            </TabBody>
        </TabKind>
    );
}
