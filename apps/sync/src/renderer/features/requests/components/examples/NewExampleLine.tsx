import { collectionStore, useCollectionRow } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { AddIcon } from '@mandor/icons';
import { useSharedResponses } from '@mandor/models';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from '@mandor/ui';

import { addShared } from '../../lib/add-shared.js';
import { requestsAt } from '../../lib/shared-calls.js';
import { SharedChoices } from './SharedChoices.js';

type NewExampleLineProps = { onEmpty: () => void };

/**
 * «New example» of a request. With no shared response it makes an empty one at once; with some,
 * it first asks which: an empty one, or one of them.
 */
export function NewExampleLine({ onEmpty }: NewExampleLineProps) {
    const labels = useMessages('requests');
    const responses = useSharedResponses();

    if (responses.length === 0) {
        return (
            <MenuItem onSelect={onEmpty}>
                <AddIcon />
                {labels('newExample')}
            </MenuItem>
        );
    }

    return <NewExampleChoices onEmpty={onEmpty} />;
}

function NewExampleChoices({ onEmpty }: NewExampleLineProps) {
    const labels = useMessages('requests');
    const responses = useSharedResponses();
    const { node, workspaceId } = useCollectionRow();
    const tell = useFailureToast();

    return (
        <MenuSub>
            <MenuSubTrigger>
                <AddIcon />
                {labels('newExample')}
            </MenuSubTrigger>
            <MenuSubContent>
                <MenuItem onSelect={onEmpty}>
                    <AddIcon />
                    {labels('emptyExample')}
                </MenuItem>
                <MenuSeparator />
                <SharedChoices
                    callers={requestsAt([node], node.path)}
                    onChoose={(response) => {
                        collectionStore.getState().openExamples(workspaceId, node.path, true);
                        fireAndForget(
                            addShared(workspaceId, response, node.path).then((result) => {
                                if (!result.ok) {
                                    tell(result.error.code);
                                }
                            }),
                        );
                    }}
                    responses={responses}
                />
            </MenuSubContent>
        </MenuSub>
    );
}
