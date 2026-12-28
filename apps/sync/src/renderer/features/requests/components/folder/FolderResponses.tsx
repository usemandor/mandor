import { useMessages } from '@mandor/i18n';
import { Button, EmptyState, SplitHalf, SplitPane, useRemembered } from '@mandor/ui';

import { useFolderResponses } from '../../hooks/useFolderResponses.js';
import { FolderResponsesContext, useFolderResponsesView } from './folder-responses-context.js';
import { FolderResponseEditor } from './FolderResponseEditor.js';
import { FolderResponseList } from './FolderResponseList.js';

/**
 * The answers every request under a collection or a folder may get, in its tab: the list of them
 * and, beside it, the same editor an example of a request has, with no request and no send.
 */
export function FolderResponses() {
    const view = useFolderResponses();

    if (view === null) {
        return null;
    }

    return (
        <FolderResponsesContext value={view}>
            <ResponsesBody />
        </FolderResponsesContext>
    );
}

function ResponsesBody() {
    const messages = useMessages('requests');
    const { add, responses } = useFolderResponsesView();
    const [split, setSplit] = useRemembered('folder-responses-split', 30);

    if (responses.length === 0) {
        return (
            <div className="flex h-full min-h-0 flex-col" data-part="folder-responses">
                <EmptyState
                    description={messages('folderResponsesEmptyHint')}
                    icon="arrow-inbound"
                    title={messages('folderResponsesEmpty')}
                >
                    <Button onClick={add} variant="secondary">
                        {messages('folderResponseNew')}
                    </Button>
                </EmptyState>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="folder-responses">
            <SplitPane
                className="min-h-0 flex-1"
                direction="fit"
                label={messages('folderResponsesResize')}
                onValueChange={setSplit}
                value={split}
            >
                <SplitHalf>
                    <FolderResponseList />
                </SplitHalf>
                <SplitHalf>
                    <FolderResponseEditor />
                </SplitHalf>
            </SplitPane>
        </div>
    );
}
