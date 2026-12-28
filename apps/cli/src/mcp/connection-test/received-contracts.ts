import { calledModels, textContract } from '@mandor/runner';
import {
    type CollectionItem,
    INBOUND_ADDRESS,
    inboundAddressOf,
    inboundCandidates,
    type InboundKind,
    type MessageItem,
    parseCollectionItem,
    parseMessageItem,
    parseSocketIoMessageItem,
    type SocketIoMessageItem,
} from '@mandor/schema';
import { itemFile, readCollectionTree, readHashed } from '@mandor/store-fs';

import type { Target } from './connection-target.js';

/** One frame that came in, whole, and its place among those the test answers. */
export type ArrivedFrame = {
    at: number;
    direction: string;
    data: string;
    event?: string | undefined;
};

/** What a frame says of the schema of the saved message that owns its channel or event. */
export type ReceivedContract = Awaited<ReturnType<typeof textContract>> & { message: string };

type Saved = { name: string; address: string | undefined; schema: string };

const READ: Record<InboundKind, (item: CollectionItem) => MessageItem | SocketIoMessageItem> = {
    message: parseMessageItem,
    socketio: parseSocketIoMessageItem,
};

async function savedMessages({ found }: Target, kind: InboundKind): Promise<Saved[]> {
    const { root } = found.repo;
    const { id } = found.workspace;
    const { nodes } = await readCollectionTree(root, id);
    const saved: Saved[] = [];

    for (const { path } of inboundCandidates(nodes, kind)) {
        const { value } = await readHashed(itemFile(root, id, path), parseCollectionItem);
        const message = READ[kind](value);
        const address = INBOUND_ADDRESS[kind](message);

        saved.push({ name: message.name, address, schema: message.schema ?? '' });
    }

    return saved;
}

/**
 * Each frame that came in against the schema of the message that judges it, by the rule the
 * timeline of the app follows. A frame no message owns, or whose message has no schema, is left
 * without a verdict.
 */
export async function receivedContracts(
    target: Target,
    arrived: readonly ArrivedFrame[],
): Promise<Map<number, ReceivedContract>> {
    const read = new Map<InboundKind, Saved[]>();
    const contracts = new Map<number, ReceivedContract>();

    for (const frame of arrived) {
        const asked = inboundAddressOf(frame);

        if (asked === null) {
            continue;
        }

        const saved = read.get(asked.kind) ?? (await savedMessages(target, asked.kind));
        const owner = saved.find(({ address }) => address === asked.channel);

        read.set(asked.kind, saved);

        if (owner !== undefined && owner.schema.trim() !== '') {
            const { root } = target.found.repo;
            const models = await calledModels(root, target.found.workspace.id, [owner.schema]);
            const verdict = await textContract(owner.schema, frame.data, models);

            contracts.set(frame.at, { message: owner.name, ...verdict });
        }
    }

    return contracts;
}
