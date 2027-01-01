import { parseWith } from '../format/parse-with.js';
import type { GrpcMessageItem } from './grpc-message-item.js';
import { grpcMessageItemSchema } from './grpc-message-item-schema.js';
import type { MessagePayloadType } from './message-payload-type.js';

export type CreateGrpcMessageItemInput = {
    name: string;
    method?: string | undefined;
    payload?: string | undefined;
    description?: string | undefined;
    payloadType?: MessagePayloadType | undefined;
    schema?: string | undefined;
};

/** Makes a gRPC message with nothing but a name; the method is what the person picks next. */
export function createGrpcMessageItem(input: CreateGrpcMessageItemInput): GrpcMessageItem {
    return parseWith(grpcMessageItemSchema, input);
}
