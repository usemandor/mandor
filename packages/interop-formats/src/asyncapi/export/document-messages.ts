import {
    firstNameThat,
    type InteropDocument,
    type InteropMessage,
    type InteropOperation,
    type InteropPayloadSchema,
    exactJsonText,
    exactParse,
    type Hoisted,
    isRecord,
    schemaComponents,
    standardExtras,
} from '@mandor/interop-core';

import { CONTENT_TYPE_SAID } from '../document/content-types.js';
import { ENCODING_BESIDE, samplesOfTexts } from '../document/payload-samples.js';
import { withSchemaPlaces } from '../document/schema-places.js';
import { withMqttMessage } from './mqtt-bindings.js';
import { pointerOf } from './pointer-of.js';
import { withStompMessage } from './stomp-written.js';

type Message = Record<string, unknown>;

/** The messages of a document as it writes them, and where each operation finds its own. */
export type WrittenMessages = {
    /** What each channel offers, by the name of the channel and the alias of the message. */
    channels: ReadonlyMap<string, ReadonlyMap<string, Message>>;
    /** The messages several operations say word for word, written once. */
    components: ReadonlyMap<string, Message>;
    /** The models the schemas of the messages carried, each written once for all of them. */
    schemas: Record<string, unknown>;
    /** The pointer to the message of every operation that carries one. */
    pointers: ReadonlyMap<InteropOperation, string>;
};

/**
 * Where every message is written. One that several operations say word for word goes to
 * `components`, and their channels point at it; any other lands whole in its channel. The
 * operations always point at the channel: in 3.x their message has to belong to it. Two messages
 * of one name that say different things keep an alias each, and the one that had to be numbered
 * says its name inside.
 */
export function messagesOfDocument(
    ir: Pick<InteropDocument, 'operations' | 'payloadSchemas' | 'models'>,
): WrittenMessages {
    const models = schemaComponents(ir.models);
    const bodies = new Map(
        ir.operations.flatMap((operation) =>
            operation.message === undefined
                ? []
                : [
                      [
                          operation,
                          withStompMessage(
                              withMqttMessage(
                                  bodyOf(operation.message, ir.payloadSchemas, models.hoisted),
                                  operation.mqtt,
                              ),
                              operation.stomp,
                          ),
                      ] as const,
                  ],
        ),
    );
    const components = sharedMessages(bodies);
    const channels = new Map<string, Map<string, Message>>();
    const pointers = new Map<InteropOperation, string>();

    for (const [operation, body] of bodies) {
        const offered = channels.get(operation.channel) ?? new Map<string, Message>();
        const alias = offer(offered, nameOf(operation), writtenAs(operation, body, components));

        channels.set(operation.channel, offered);
        pointers.set(
            operation,
            `#/channels/${pointerOf(operation.channel)}/messages/${pointerOf(alias)}`,
        );
    }

    return { channels, components, schemas: models.components(), pointers };
}

/** Adds a message to the ones a channel offers and says the alias it answers to there. */
function offer(offered: Map<string, Message>, name: string, message: Message): string {
    const alias = firstNameThat(name, (candidate) => {
        const standing = offered.get(candidate);

        return standing === undefined || sameWords(standing, named(message, name, candidate));
    });

    offered.set(alias, named(message, name, alias));

    return alias;
}

/** What a channel writes of a message: a pointer to the shared one, or the message itself. */
function writtenAs(
    operation: InteropOperation,
    body: Message,
    components: ReadonlyMap<string, Message>,
): Message {
    const schema = operation.message?.payloadSchema;

    return schema !== undefined && components.has(schema)
        ? { $ref: `#/components/messages/${pointerOf(schema)}` }
        : body;
}

/**
 * The messages several operations promise by the same schema, when all of them say exactly the
 * same: one body can stand for them only then. An edited sample keeps every one in its channel.
 * A shared body says its name, because a reader takes it from the first channel that points at it.
 */
function sharedMessages(bodies: ReadonlyMap<InteropOperation, Message>): Map<string, Message> {
    const shared = new Map<string, Message>();
    const bySchema = Map.groupBy(bodies, ([operation]) => operation.message?.payloadSchema);

    for (const [schema, uses] of bySchema) {
        const [first, ...rest] = uses.map(([operation, body]) => ({
            name: nameOf(operation),
            ...body,
        }));
        const oneBody = rest.length > 0 && rest.every((each) => sameWords(each, first));

        if (schema !== undefined && first !== undefined && oneBody) {
            shared.set(schema, first);
        }
    }

    return shared;
}

/** The message under a key of the document: it says its own name when the key is another. */
function named(message: Message, name: string, key: string): Message {
    return key === name || '$ref' in message ? message : { name, ...message };
}

function nameOf(operation: InteropOperation): string {
    return operation.message?.name ?? operation.name;
}

function sameWords(left: Message, right: Message | undefined): boolean {
    return exactJsonText(left) === exactJsonText(right);
}

/** What AsyncAPI lists on a message and no field of ours holds: an import keeps them loose. */
const LOOSE_KEYS = new Set([
    'bindings',
    'contentType',
    'correlationId',
    'description',
    'externalDocs',
    'headers',
    'name',
    'summary',
    'tags',
    'title',
    'traits',
]);

/**
 * One message as the document speaks it: the schema it promises, the samples it shipped, and
 * whatever else it carried. The schema travels as the object the format wants; text that does
 * not parse arrives empty rather than half-written.
 */
function bodyOf(
    message: InteropMessage,
    schemas: Record<string, InteropPayloadSchema>,
    hoisted: Hoisted,
): Message {
    const { payloadSchema, payloadType: type = 'json' } = message;
    const payload = schemas[payloadSchema ?? '']?.text;

    return {
        ...(payloadSchema === undefined ? {} : { payload: written(schemaOf(payload), hoisted) }),
        ...CONTENT_TYPE_SAID[type],
        ...(message.binaryEncoding === undefined
            ? {}
            : { [ENCODING_BESIDE]: message.binaryEncoding }),
        ...samplesOfTexts(message.examples, type),
        ...withSchemaPlaces(standardExtras(message.extras, LOOSE_KEYS), hoisted),
    };
}

/** A schema with its definitions gone to the components of the document, which can name them. */
function written(schema: unknown, hoisted: Hoisted): unknown {
    return isRecord(schema) ? hoisted(schema) : schema;
}

function schemaOf(text = '{}'): unknown {
    try {
        return exactParse(text);
    } catch {
        return {};
    }
}
