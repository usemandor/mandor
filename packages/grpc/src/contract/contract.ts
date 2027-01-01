import type { DecodeOptions } from '../json/decode-message.js';

export type MethodKind = 'unary' | 'server' | 'client' | 'bidi';

export type MethodSummary = {
    name: string;
    /** The HTTP/2 path of the call: `/package.Service/Method`. */
    path: string;
    kind: MethodKind;
    input: string;
    output: string;
    comment: string | null;
};

export type ServiceSummary = {
    name: string;
    comment: string | null;
    methods: readonly MethodSummary[];
};

export type FieldSummary = {
    /** The name the field travels with in JSON. */
    name: string;
    /** The name it has in the `.proto`, also accepted on input. */
    protoName: string;
    /** A scalar keyword, or the full name of a message or an enum. */
    type: string;
    repeated: boolean;
    mapKey: string | null;
    oneof: string | null;
    required: boolean;
    /** Whether the wire tells an unset field from its default. */
    presence: boolean;
    /** The value names, for an enum. */
    values: readonly string[] | null;
    comment: string | null;
};

export type MessageSummary = {
    name: string;
    comment: string | null;
    fields: readonly FieldSummary[];
};

export type Contract = {
    services: readonly ServiceSummary[];
    describeMessage: (name: string) => MessageSummary;
    /** An input to start from, as a JSON value. */
    exampleInputOf: (name: string) => unknown;
    /** JSON text to wire bytes. Throws `MessageError` naming the field that does not fit. */
    encode: (name: string, text: string) => Uint8Array;
    /** Wire bytes to the JSON value of the proto3 mapping. */
    decode: (name: string, bytes: Uint8Array, options?: DecodeOptions) => unknown;
    /** An `Any` of a type of the contract as JSON, `undefined` when it has none for it. */
    openAny: (typeUrl: string, bytes: Uint8Array) => unknown;
};
