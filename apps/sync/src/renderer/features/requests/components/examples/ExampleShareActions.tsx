import { exampleResource, useCollectionRow } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { DisconnectIcon, LinkIcon } from '@mandor/icons';
import { fireAndForget, originName, useFailureToast } from '@mandor/shell';
import { MenuItem, useToast } from '@mandor/ui';

import { detachExample } from '../../lib/detach-example.js';
import { shareExample } from '../../lib/share-example.js';

/**
 * The line of the menu of an example that says where its answer lives: one of its own is shared,
 * and a shared one is made its own again.
 */
export function ExampleShareActions() {
    const { example, node, workspaceId } = useCollectionRow();

    if (example === undefined || node.kind !== 'item') {
        return null;
    }

    const resource = exampleResource(originName(), workspaceId, node.path, example.key);

    if (example.shared === true) {
        return <DetachLine name={example.name} resource={resource} />;
    }

    return <ShareLine resource={resource} />;
}

type DetachLineProps = { name: string; resource: string };

function DetachLine({ name, resource }: DetachLineProps) {
    const labels = useMessages('requests');
    const tell = useFailureToast();

    return (
        <MenuItem
            onSelect={() => {
                fireAndForget(
                    detachExample(resource, name).then((code) => {
                        if (code !== null) {
                            tell(code);
                        }
                    }),
                );
            }}
        >
            <DisconnectIcon />
            {labels('detachExample')}
        </MenuItem>
    );
}

type ShareLineProps = { resource: string };

function ShareLine({ resource }: ShareLineProps) {
    const labels = useMessages('requests');
    const { notify } = useToast();
    const tell = useFailureToast();

    return (
        <MenuItem
            onSelect={() => {
                fireAndForget(
                    shareExample(resource).then((shared) => {
                        if ('code' in shared) {
                            tell(shared.code);

                            return;
                        }

                        if (shared.kind === 'changesRequest') {
                            notify({ title: labels('shareChangesRequest'), tone: 'info' });
                        }
                    }),
                );
            }}
        >
            <LinkIcon />
            {labels('shareExample')}
        </MenuItem>
    );
}
