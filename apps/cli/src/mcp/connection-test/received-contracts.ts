import { calledModels, textContract } from '@mandor/runner';
import {
    type CollectionItem,
    type ConnectionTransport,
    INBOUND_ADDRESS,
    inboundAddressOf,
    inboundCandidates,
    type InboundKind,
    judgeableFrame,
    judgedPayload,
    MESSAGE_ITEM_KIND,
    type MessageItem,
    type MqttMessageItem,
    parseCollectionItem,
    parseMessageItem,
    parseMqttMessageItem,
    parseSocketIoMessageItem,
    parseStompMessageItem,
    type SocketIoMessageItem,
    type StompMessageItem,
} from '@mandor/schema';
import { itemFile, readCollectionTree, readHashed } from '@mandor/store-fs';

import type { Target } from './connection-target.js';

/** One frame that came in, whole, and its place among those the test answers. */
export type ArrivedFrame = {
    at: number;
    direction: string;
    data: string;
    event?: string | undefined;
    replyTo?: string | undefined;
    binary?: boolean | undefined;
    args?: number | undefined;
    asString?: boolean | undefined;
    /** Only MQTT says it: the name of the frame is then a topic. */
    qos?: number | undefined;
    /** Only a broker carries them; with no `qos`, the name is a STOMP destination. */
    properties?: object | undefined;
};

type Verdict = Awaited<ReturnType<typeof textContract>>;

/** What a frame says of the schema of the saved message that judges it. */
export type ReceivedContract =
    | (Verdict & { message: string })
    /** It names no channel and meets none of the messages the server sends without one. */
    | { result: 'unmatched'; tried: number };

type Saved = { name: string; address: string | undefined; incoming: boolean; schema: string };

type SavedOf = (kind: InboundKind) => Promise<Saved[]>;

type Judging = MessageItem | MqttMessageItem | SocketIoMessageItem | StompMessageItem;

const READ: Record<InboundKind, (item: CollectionItem) => Judging> = {
    message: parseMessageItem,
    mqtt: parseMqttMessageItem,
    socketio: parseSocketIoMessageItem,
    stomp: parseStompMessageItem,
};

async function savedMessages({ found }: Target, kind: InboundKind): Promise<Saved[]> {
    const { root } = found.repo;
    const { id } = found.workspace;
    const { nodes } = await readCollectionTree(root, id);
    const saved: Saved[] = [];

    for (const { path, direction } of inboundCandidates(nodes, kind)) {
        const { value } = await readHashed(itemFile(root, id, path), parseCollectionItem);
        const message = READ[kind](value);
        const address = INBOUND_ADDRESS[kind](message);
        const incoming = direction === 'incoming';

        saved.push({ name: message.name, address, incoming, schema: message.schema ?? '' });
    }

    return saved;
}

async function namedVerdict(
    { found }: Target,
    { name, schema }: Saved,
    data: string,
): Promise<Verdict & { message: string }> {
    const models = await calledModels(found.repo.root, found.workspace.id, [schema]);

    return { message: name, ...(await textContract(schema, data, models)) };
}

function readsAsJson(data: string): boolean {
    try {
        JSON.parse(data);

        return true;
    } catch {
        return false;
    }
}

/** The transports whose server may send a message that no channel or event names. */
const TAKES_UNNAMED: Record<ConnectionTransport, boolean> = {
    websocket: true,
    socketio: false,
    graphql: false,
    mqtt: false,
    sse: true,
    stomp: false,
    grpc: false,
};

/** Only some have messages with no channel, and only a JSON object is judged by one. */
function judgedWithoutChannel({ open }: Target, frame: ArrivedFrame): boolean {
    return TAKES_UNNAMED[open.transport] && judgeableFrame(frame) && readsAsJson(frame.data);
}

/** A message the server sends on no channel of its own: any frame that names none may be it. */
function takesAnyFrame({ address, incoming, schema }: Saved): boolean {
    return (address ?? '') === '' && incoming && schema.trim() !== '';
}

/**
 * The one of them a frame meets, as a channel of several messages reads in AsyncAPI. One that
 * could not be checked is not one it fails.
 */
async function amongUnaddressed(
    target: Target,
    saved: readonly Saved[],
    data: string,
): Promise<ReceivedContract | undefined> {
    const candidates = saved.filter(takesAnyFrame);
    const verdicts = await Promise.all(candidates.map((each) => namedVerdict(target, each, data)));

    if (verdicts.length === 0) {
        return undefined;
    }

    const met =
        verdicts.find(({ result }) => result === 'matches') ??
        verdicts.find(({ result }) => result !== 'differs');

    return met ?? { result: 'unmatched', tried: verdicts.length };
}

async function contractOf(
    target: Target,
    savedOf: SavedOf,
    frame: ArrivedFrame,
): Promise<ReceivedContract | undefined> {
    const asked = inboundAddressOf(frame);

    if (asked === null) {
        return judgedWithoutChannel(target, frame)
            ? amongUnaddressed(target, await savedOf(MESSAGE_ITEM_KIND), frame.data)
            : undefined;
    }

    const saved = await savedOf(asked.kind);
    const owner = saved.find(({ address }) => address === asked.channel);

    if (owner === undefined || owner.schema.trim() === '') {
        return undefined;
    }

    return namedVerdict(target, owner, judgedPayload(frame));
}

/**
 * Each frame that came in against the schema of the message that judges it, by the rule the
 * timeline of the app follows; a WebSocket or stream frame that names no channel is read against every
 * message of the server that has none. A frame nothing documents is left without a verdict.
 */
export async function receivedContracts(
    target: Target,
    arrived: readonly ArrivedFrame[],
): Promise<Map<number, ReceivedContract>> {
    const read = new Map<InboundKind, Promise<Saved[]>>();
    const contracts = new Map<number, ReceivedContract>();

    function savedOf(kind: InboundKind): Promise<Saved[]> {
        const saved = read.get(kind) ?? savedMessages(target, kind);

        read.set(kind, saved);

        return saved;
    }

    for (const frame of arrived) {
        const contract = await contractOf(target, savedOf, frame);

        if (contract !== undefined) {
            contracts.set(frame.at, contract);
        }
    }

    return contracts;
}
