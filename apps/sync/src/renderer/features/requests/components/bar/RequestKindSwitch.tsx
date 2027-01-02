import { useMessages } from '@mandor/i18n';
import { Icon, type IconName } from '@mandor/icons';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type SendableKind,
} from '@mandor/schema';
import { cn, IconButton, Menu, MenuContent, MenuTrigger } from '@mandor/ui';

import { changeRequestKind } from '../../lib/change-request-kind.js';
import { REQUEST_KIND_WORD, loosePartsOf } from '../../lib/loose-resource.js';
import { RequestKindItem } from './RequestKindItem.js';

/** Each protocol in its own hue: HTTP in the tone of information, GraphQL and gRPC in theirs. */
const PROTOCOL_TONE: Record<SendableKind, string> = {
    [GRAPHQL_REQUEST_ITEM_KIND]: 'text-text-method-graphql',
    [GRPC_REQUEST_ITEM_KIND]: 'text-transport-grpc',
    [REQUEST_ITEM_KIND]: 'text-text-info',
};

const KIND_ICON: Record<SendableKind, IconName> = {
    [GRAPHQL_REQUEST_ITEM_KIND]: 'graphql',
    [GRPC_REQUEST_ITEM_KIND]: 'transport-grpc',
    [REQUEST_ITEM_KIND]: 'http',
};

type RequestKindSwitchProps = {
    /** The kind the request speaks now. */
    kind: SendableKind;
    /** The request the trail stands for: only one saved nowhere can still change its kind. */
    resource: string;
};

/**
 * The protocol at the head of the trail. A request saved nowhere can still change it: the glyph is
 * a button that offers HTTP, GraphQL and gRPC, and what the request held of the kind it leaves waits in
 * the window for it to come back. A request of the collection keeps the kind its file was made
 * with, so there the glyph only says it.
 */
export function RequestKindSwitch({ kind, resource }: RequestKindSwitchProps) {
    const labels = useMessages('requests');

    function pick(to: SendableKind): void {
        changeRequestKind(resource, to, {
            [GRAPHQL_REQUEST_ITEM_KIND]: labels(REQUEST_KIND_WORD[GRAPHQL_REQUEST_ITEM_KIND]),
            [GRPC_REQUEST_ITEM_KIND]: labels(REQUEST_KIND_WORD[GRPC_REQUEST_ITEM_KIND]),
            [REQUEST_ITEM_KIND]: labels(REQUEST_KIND_WORD[REQUEST_ITEM_KIND]),
        });
    }

    if (loosePartsOf(resource) === null) {
        return <KindGlyph kind={kind} />;
    }

    return (
        <Menu checkable>
            <MenuTrigger>
                <IconButton
                    className={PROTOCOL_TONE[kind]}
                    icon={KIND_ICON[kind]}
                    label={labels('requestKind')}
                    size="sm"
                />
            </MenuTrigger>
            <MenuContent>
                <RequestKindItem
                    checked={kind === REQUEST_ITEM_KIND}
                    kind={REQUEST_ITEM_KIND}
                    onPick={pick}
                />
                <RequestKindItem
                    checked={kind === GRAPHQL_REQUEST_ITEM_KIND}
                    kind={GRAPHQL_REQUEST_ITEM_KIND}
                    onPick={pick}
                />
                <RequestKindItem
                    checked={kind === GRPC_REQUEST_ITEM_KIND}
                    kind={GRPC_REQUEST_ITEM_KIND}
                    onPick={pick}
                />
            </MenuContent>
        </Menu>
    );
}

/** The glyph of the kind in its hue, with nothing to press. */
function KindGlyph({ kind }: Pick<RequestKindSwitchProps, 'kind'>) {
    return (
        <span className={cn('flex items-center', PROTOCOL_TONE[kind])}>
            <Icon name={KIND_ICON[kind]} />
        </span>
    );
}
