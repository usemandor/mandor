import { z } from 'zod';

import { GRPC_MESSAGE_ITEM_KIND } from '../message/grpc-message-item-kind.js';
import { grpcMessageItemSchema } from '../message/grpc-message-item-schema.js';
import { MESSAGE_ITEM_KIND } from '../message/message-item-kind.js';
import { messageItemSchema } from '../message/message-item-schema.js';
import { MQTT_MESSAGE_ITEM_KIND } from '../message/mqtt-message-item-kind.js';
import { mqttMessageItemSchema } from '../message/mqtt-message-item-schema.js';
import { exampleEntrySchema } from '../named-response/shared-entry.js';
import { SOCKETIO_MESSAGE_ITEM_KIND } from '../message/socketio-message-item-kind.js';
import { socketIoMessageItemSchema } from '../message/socketio-message-item-schema.js';
import { STOMP_MESSAGE_ITEM_KIND } from '../message/stomp-message-item-kind.js';
import { stompMessageItemSchema } from '../message/stomp-message-item-schema.js';
import { OPERATION_ITEM_KIND } from '../operation/operation-item-kind.js';
import { operationItemSchema } from '../operation/operation-item-schema.js';
import { GRAPHQL_REQUEST_ITEM_KIND } from '../request/graphql-request-item-kind.js';
import { graphqlRequestItemFields } from '../request/graphql-request-item-schema.js';
import { GRPC_REQUEST_ITEM_KIND } from '../request/grpc-request-item-kind.js';
import { grpcRequestItemFields } from '../request/grpc-request-item-schema.js';
import { currentItemOf } from '../request/legacy-graphql-body.js';
import { REQUEST_ITEM_KIND } from '../request/request-item-kind.js';
import {
    requestBodySchema,
    requestExampleOverridesSchema,
    requestExampleSchema,
    requestItemFields,
    requestSettingsFieldsSchema,
    writtenResponseHeaders,
} from '../request/request-item-schema.js';

/**
 * One example as a file writes it, the body it changes read with `body`. The disk reads the old
 * block of default settings as a request that keeps none, which rewrites a value that is valid
 * either way; here the value stays as it is.
 */
export function writtenExampleWith<Body extends z.ZodType>(body: Body) {
    return requestExampleSchema.extend({
        ...writtenResponseHeaders,
        request: requestExampleOverridesSchema
            .extend({
                settings: requestSettingsFieldsSchema.optional(),
                body: body.optional(),
            })
            .optional(),
    });
}

/** The settings of a request and its examples as a file writes them, each entry read by `entry`. */
export function writtenSettingsWith<Entry extends z.ZodType>(entry: Entry) {
    return {
        settings: requestSettingsFieldsSchema.default({}),
        examples: z.array(entry).default([]),
    };
}

const writtenSettings = writtenSettingsWith(
    exampleEntrySchema(writtenExampleWith(requestBodySchema)),
);

/**
 * The body each kind of item keeps in a file, as the disk reads it. The name travels in the
 * envelope, so the body does not carry it. It checks the shape and changes none of it.
 */
export const itemBodySchemas = {
    [REQUEST_ITEM_KIND]: requestItemFields.omit({ name: true }).extend(writtenSettings),
    [GRAPHQL_REQUEST_ITEM_KIND]: graphqlRequestItemFields
        .omit({ name: true })
        .extend(writtenSettings),
    [GRPC_REQUEST_ITEM_KIND]: grpcRequestItemFields.omit({ name: true }).extend(writtenSettings),
    [MESSAGE_ITEM_KIND]: messageItemSchema.omit({ name: true }),
    [SOCKETIO_MESSAGE_ITEM_KIND]: socketIoMessageItemSchema.omit({ name: true }),
    [OPERATION_ITEM_KIND]: operationItemSchema.omit({ name: true }),
    [MQTT_MESSAGE_ITEM_KIND]: mqttMessageItemSchema.omit({ name: true }),
    [STOMP_MESSAGE_ITEM_KIND]: stompMessageItemSchema.omit({ name: true }),
    [GRPC_MESSAGE_ITEM_KIND]: grpcMessageItemSchema.omit({ name: true }),
};

/** Every kind of item some app opens. */
export type ItemKind = keyof typeof itemBodySchemas;

/** A map, so a kind named like a property of an object is a kind nobody opens. */
const SCHEMA_OF_KIND = new Map<string, z.ZodType>(Object.entries(itemBodySchemas));

/**
 * Why the body of an item is not one of its kind, said with the path of the field, or undefined
 * when it is. The body is read as the disk reads it, so a request of HTTP that an older release
 * wrote with a GraphQL body is a body of the kind it becomes. A kind no app opens has no body to
 * be right.
 */
export function itemBodyProblem(kind: string, body: Record<string, unknown>): string | undefined {
    const current = currentItemOf(kind, body);
    const schema = SCHEMA_OF_KIND.get(current.kind);

    if (schema === undefined) {
        return `kind: "${kind}" is not a kind of item any app opens`;
    }

    const issue = schema.safeParse(current.fields).error?.issues[0];

    return issue === undefined
        ? undefined
        : `${['body', ...issue.path].map(String).join('.')}: ${issue.message}`;
}
