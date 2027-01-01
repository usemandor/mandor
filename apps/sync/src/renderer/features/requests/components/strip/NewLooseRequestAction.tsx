import { ItemKindItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type SendableKind,
} from '@mandor/schema';
import { useTabStrip } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuTrigger } from '@mandor/ui';

import { openLooseRequest } from '../../lib/open-loose-request.js';

/**
 * The add at the end of every strip: a new request that belongs to no collection yet, of HTTP,
 * GraphQL or gRPC, opened in the group of the strip that asked. It works at once; where it goes is asked
 * when it is saved, and until then its kind can still change.
 */
export function NewLooseRequestAction() {
    const { groupId } = useTabStrip();
    const messages = useMessages('requests');

    function open(kind: SendableKind, name: string): void {
        openLooseRequest(groupId, kind, name);
    }

    return (
        <Menu>
            <MenuTrigger>
                <IconButton icon="add" label={messages('newRequest')} />
            </MenuTrigger>
            <MenuContent>
                <ItemKindItem
                    kind={REQUEST_ITEM_KIND}
                    onSelect={(name) => {
                        open(REQUEST_ITEM_KIND, name);
                    }}
                />
                <ItemKindItem
                    kind={GRAPHQL_REQUEST_ITEM_KIND}
                    onSelect={(name) => {
                        open(GRAPHQL_REQUEST_ITEM_KIND, name);
                    }}
                />
                <ItemKindItem
                    kind={GRPC_REQUEST_ITEM_KIND}
                    onSelect={(name) => {
                        open(GRPC_REQUEST_ITEM_KIND, name);
                    }}
                />
            </MenuContent>
        </Menu>
    );
}
