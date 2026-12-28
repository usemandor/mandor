import { useGroupItemCount } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { IconButton, RowList, Tooltip } from '@mandor/ui';
import { exampleKeys } from '@mandor/schema';

import { useFolderResponsesView } from './folder-responses-context.js';
import { FolderResponseRow } from './FolderResponseRow.js';

/** The answers of the group, each by its code and its name, under how many requests take them. */
export function FolderResponseList() {
    const messages = useMessages('requests');
    const { add, name, path, responses } = useFolderResponsesView();
    const count = useGroupItemCount(path);
    const keys = exampleKeys(responses);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="folder-response-list">
            <div className="flex h-section shrink-0 items-center gap-gap-icon-text ps-pad-panel pe-gap-tight">
                <p className="min-w-0 flex-1 truncate text-xs text-text-secondary">
                    {messages('folderResponsesFor', { count, name })}
                </p>
                <Tooltip content={messages('folderResponseNew')}>
                    <IconButton
                        icon="add"
                        label={messages('folderResponseNew')}
                        onClick={add}
                        size="sm"
                    />
                </Tooltip>
            </div>
            <RowList className="min-h-0 flex-1 overflow-y-auto" label={messages('folderResponses')}>
                {responses.map((response, at) => (
                    <FolderResponseRow id={keys[at] ?? ''} key={keys[at]} response={response} />
                ))}
            </RowList>
        </div>
    );
}
