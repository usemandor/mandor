import type { Degradation } from '../resource/degradation.js';
import {
    type AuthConfig,
    type ConnectionTransport,
    MESSAGE_DIRECTIONS,
    type BinaryEncoding,
    type MessagePayloadType,
    type MqttMessageItem,
    type RequestScriptEvent,
    type ResponseCookie,
    type ResponseHeader,
    type StompMessageItem,
} from '@mandor/schema';

/**
 * What a document describes, said in words Mandor owns and no format does. Every importer of
 * every standard produces one of these, and everything downstream — the plan, the apply — reads
 * it without knowing which standard it came from.
 *
 * The document talks about the application it describes. Turning its voice into Mandor's is the
 * mapper's job, and by the time an operation is here, `direction` already means this side of the
 * wire: `outgoing` is something Mandor sends, `incoming` is something Mandor expects to receive.
 */
export type InteropDocument = {
    /** What the service calls itself, as the import will want to name what it creates. */
    name: string;
    /** The version the document declares of itself. Absent: the format writes the one it always did. */
    version?: string | undefined;
    /** What the document says of itself. Absent: it says nothing, or the format has no such thing. */
    description?: string | undefined;
    /** Stable for the same source document across imports; it is what makes a re-import an update. */
    sourceId: string;
    /** One entry per endpoint the document offers. A workspace gets one connection per entry. */
    servers: InteropServer[];
    /** The named security the document declares; servers and operations point at it by name. */
    security: Record<string, InteropSecurityScheme>;
    /** The addresses the traffic travels. Each one becomes a folder of the collection. */
    channels: InteropChannel[];
    /** One entry per operation the document declares, carrying its message when it has one. */
    operations: InteropOperation[];
    /** The security the document asks of every operation that does not say otherwise. */
    defaultSecurity: string[];
    /** The payload schemas the document declares by name; messages point at them by name too. */
    payloadSchemas: Record<string, InteropPayloadSchema>;
    /** The schemas the workspace keeps by name, in the order of the document. Absent: none. */
    models?: InteropModel[] | undefined;
    /** The responses the workspace keeps by name, in the order of the document. Absent: none. */
    responses?: InteropSharedResponse[] | undefined;
    /**
     * What the document as a whole says about itself the import wants the user to read: a
     * conversion it made, a section it kept loose. One line each, in the format's own words. A
     * note is not a loss of one resource — that is a degradation, and it blocks the row.
     */
    notes: Degradation[];
    /** Everything else the document carried, kept because dropping it would drop someone's work. */
    extras: Record<string, unknown>;
    /** Variables of the document as a whole. Absent: the format has no such thing. */
    variables?: InteropVariable[] | undefined;
    /** Environments the document is or brings. Absent: the format has none. */
    environments?: InteropEnvironment[] | undefined;
    /**
     * Folders of the document's own tree, parents first. Absent: folders come from a tag or a
     * channel, as the format has no tree of its own.
     */
    groups?: InteropGroup[] | undefined;
    /**
     * How the groups and the operations mix as the document lists them, parents first. Absent: the
     * groups come first.
     */
    sequence?: ('folder' | 'item')[] | undefined;
    /** Scripts of the document as a whole. */
    scripts?: InteropScript[] | undefined;
};

/** One schema the document declares by a name the workspace keeps: a `$ref` calls it by that. */
export type InteropModel = {
    name: string;
    /** The key the document files it under, when its name had to be another. */
    key?: string | undefined;
    /** Its JSON text. */
    schema: string;
    description?: string | undefined;
};

/** A variable as the document wrote it. The name is not checked here: the mapper decides what Mandor can hold. */
export type InteropVariable = {
    name: string;
    value: string;
    enabled: boolean;
    secret: boolean;
};

export type InteropEnvironment = {
    name: string;
    variables: InteropVariable[];
    extras: Record<string, unknown>;
};

/**
 * A script as the document wrote it, by the moment it runs at. It lands in the own script of that
 * moment, as it came and not yet approved: nothing runs it until a person does.
 */
export type InteropScript = {
    event: RequestScriptEvent;
    source: string;
    enabled: boolean;
};

/** A folder of the document's own tree, rather than one derived from a tag or a channel. */
export type InteropGroup = {
    /** Names from the top down, its own last. Unique within the document. */
    path: string[];
    description?: string | undefined;
    /** Variables the group declares. Absent: the format has none at this level. */
    variables?: InteropVariable[] | undefined;
    /** null = inherits from the group above; [] = no auth. */
    security: string[] | null;
    scripts: InteropScript[];
    extras: Record<string, unknown>;
};

/** The two sides of the wire, already told from Mandor's point of view. */
export const INTEROP_DIRECTIONS = MESSAGE_DIRECTIONS;

export type InteropDirection = (typeof INTEROP_DIRECTIONS)[number];

export type InteropServer = {
    /** Unique within the document, because operations point at servers by name. */
    name: string;
    /** What the document says this endpoint is for. */
    description?: string | undefined;
    /** As the document states it. What `{{var}}` it carries resolves against the workspace, later. */
    url: string;
    /** What the document says speaks at this endpoint. The mapper chooses the transport it maps to. */
    protocol: string;
    /** The version of that protocol, when the document says one. */
    protocolVersion?: string | undefined;
    /** Names of security schemes this endpoint asks for. Values are never carried here. */
    security: string[];
    /** The `{name}` placeholders of the url, each with the value it takes when nobody says otherwise. */
    variables: Record<string, InteropServerVariable>;
    extras: Record<string, unknown>;
};

export type InteropServerVariable = {
    default: string;
    enum?: string[] | undefined;
    description?: string | undefined;
};

export type InteropSecurityScheme = {
    /** What the document calls it, kept as written: the mapper is who knows what Mandor can do with it. */
    type: string;
    extras: Record<string, unknown>;
};

export type InteropChannel = {
    /** Unique within the document, because operations point at channels by name. */
    name: string;
    /** What the wire calls this address: the topic, the event, the path. */
    address: string;
    /** The address as written, when `address` carries values in its place: the item keeps its name. */
    template?: string | undefined;
    /** What the document says this channel is for, kept for the item that describes itself. */
    description?: string | undefined;
    /** The servers the channel is offered on, by name; absent when it is offered on all of them. */
    servers?: string[] | undefined;
    extras: Record<string, unknown>;
};

export type InteropOperation = {
    /** Unique within the document; it becomes the name of the item the import writes. */
    name: string;
    /** The name of the channel this operation travels. */
    channel: string;
    /** Already told from Mandor's side. The flip from the document's voice happened in the mapper. */
    direction: InteropDirection;
    /** It answers another operation of the document, which declares it in its `reply`. */
    reply?: boolean | undefined;
    /** The message the operation carries. Absent when the document describes the address alone. */
    message?: InteropMessage | undefined;
    /** The transport that sends the message, when a workspace or a mark of the document says it. */
    transport?: ConnectionTransport | undefined;
    /** The event a Socket.IO message is emitted by, when the address of its channel is a namespace. */
    event?: string | undefined;
    /** How an MQTT message is published; its topic is the address of its channel. */
    mqtt?: InteropMqttPublish | undefined;
    /** How a STOMP message is sent; its destination is the address of its channel. */
    stomp?: InteropStompSend | undefined;
    /** Names of security schemes using this operation asks for. */
    security: string[];
    /** What a request/response operation says beyond a message: method, path, parameters. */
    http?: InteropHttpOperation | undefined;
    /** The folder of the first level a message hangs from, when a workspace says it. */
    group?: string | undefined;
    /** What a workspace labels the message with, beyond the folder it hangs from. */
    tags?: string[] | undefined;
    extras: Record<string, unknown>;
};

/** How a STOMP message is sent: what the protocol has a header for and AsyncAPI no word. */
export type InteropStompSend = Pick<StompMessageItem, 'headers' | 'receipt'> & {
    /** Nobody gave it a destination: the address of its channel is no destination. */
    isDestinationless?: boolean | undefined;
};

/** What an MQTT publish says beside its topic and its payload. */
export type InteropMqttPublish = Pick<MqttMessageItem, 'qos' | 'retain' | 'properties'> & {
    /** Nobody gave it a topic: the address of its channel is its name. */
    isTopicless?: boolean | undefined;
};

/** An operation of a document that speaks request and response, as the item that sends it needs it. */
export type InteropHttpOperation = {
    /** Uppercase. */
    method: string;
    /** As the document writes it, `{name}` placeholders included: `/pets/{petId}`. */
    path: string;
    summary?: string | undefined;
    description?: string | undefined;
    tags: string[];
    parameters: InteropParameter[];
    requestBody?: InteropRequestBody | undefined;
    responses: InteropResponseExample[];
    /** Null inherits the document default; an empty list means no auth at all. */
    security: string[] | null;
    /** The whole address as the document wrote it, with no query. Absent: `path` over a server. */
    url?: string | undefined;
    /** The path of the group this request sits in. Absent: the root. */
    group?: string[] | undefined;
    scripts?: InteropScript[] | undefined;
    /** Where this operation is sent, when not to the servers of the document. */
    servers?: InteropServer[] | undefined;
};

export const INTEROP_PARAMETER_PLACES = ['query', 'header', 'path', 'cookie'] as const;

export type InteropParameterPlace = (typeof INTEROP_PARAMETER_PLACES)[number];

export type InteropParameter = {
    name: string;
    in: InteropParameterPlace;
    required: boolean;
    /** The value the item starts with, already told as text. */
    value: string;
    /** The JSON Schema of the parameter as text, when the document gives one. */
    schema?: string | undefined;
    /** Absent: the same as `required`, the rule an OpenAPI import has always followed. */
    enabled?: boolean | undefined;
    /** What the row is for, when the document says. */
    description?: string | undefined;
    /** Whether the row is one item of a list the url repeats its name for. */
    explode?: boolean | undefined;
    /** Whether a query pair was written with no `=`. */
    bare?: boolean | undefined;
};

export type InteropRequestBody = {
    contentType: string;
    /** The sample the item starts with, already told as text. */
    value: string;
    /** The JSON Schema of the body as text, when the document gives one. */
    schema?: string | undefined;
    /** That schema with its references followed, where `schema` calls models: what rows are read from. */
    shape?: string | undefined;
    required: boolean;
    /** The rows of a `form` or `urlencoded` body. */
    fields?: InteropBodyField[] | undefined;
    /** The variables of a GraphQL body, as text. */
    variables?: string | undefined;
    /** The type each part of a multipart body is declared with, by the name of its field. */
    partTypes?: Record<string, string> | undefined;
    /** Set when the document shows no example and `value` was made up. */
    madeUp?: true | undefined;
};

export type InteropBodyField = {
    key: string;
    /** For a file row, the path as the document wrote it. */
    value: string;
    enabled: boolean;
    kind: 'text' | 'file';
    contentType?: string | undefined;
    /** What the row is for, when the document says. */
    description?: string | undefined;
};

/** The request a response was saved with, in the same words as the request it hangs from. */
export type InteropExampleRequest = {
    parameters: InteropParameter[];
    requestBody?: InteropRequestBody | undefined;
    /** Absent: the auth of the request it hangs from. */
    auth?: AuthConfig | undefined;
    description?: string | undefined;
};

/** A response the document shows, kept beside the request it answers. Nothing is invented. */
export type InteropResponseExample = {
    name: string;
    status: string;
    contentType: string;
    body: string;
    /** What this answer is, and what every answer of its status is. Absent when nobody said. */
    description?: string | undefined;
    responseDescription?: string | undefined;
    /** The JSON Schema text the answer keeps. Absent when nobody wrote one. */
    schema?: string | undefined;
    headers?: ResponseHeader[] | undefined;
    cookies?: ResponseCookie[] | undefined;
    sentWith?: InteropExampleRequest | undefined;
    /** The name of the shared response that answers it. Absent for an answer of its own. */
    shared?: string | undefined;
    /** Set when the document shows no example and `body` was made up. */
    madeUp?: true | undefined;
};

/** A response the workspace keeps by name: an example of a request calls it by that. */
export type InteropSharedResponse = Omit<InteropResponseExample, 'sentWith' | 'shared'>;

export type InteropMessage = {
    name?: string | undefined;
    /** What gets sent, kept as written: `{{var}}` travels as a template and resolves on the way out. */
    payload?: string | undefined;
    /** How the payload is meant to be read. Absent until the mapper can say it with certainty. */
    payloadType?: MessagePayloadType | undefined;
    /** How the text of a binary payload is written; absent is plain text. */
    binaryEncoding?: BinaryEncoding | undefined;
    /** The name of the payload schema this payload promises to meet, in `payloadSchemas`. */
    payloadSchema?: string | undefined;
    /** The headers the message carries, as written. */
    headers?: Record<string, string> | undefined;
    /** Sample payloads the document shipped, kept as written: they are examples, not defaults. */
    examples: string[];
    extras: Record<string, unknown>;
};

export type InteropPayloadSchema = {
    /** The schema exactly as the document wrote it. The text is the contract, and it travels as text. */
    text: string;
    /** The schema followed whole, when `text` calls models: what a sample is drawn from. */
    shape?: string | undefined;
    extras: Record<string, unknown>;
};
