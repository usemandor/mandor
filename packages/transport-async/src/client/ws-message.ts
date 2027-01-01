import type { GraphqlEvent } from '../graphql/graphql-protocol.js';
import type { BrokerMessageFields } from './message-delivery.js';

/**
 * One frame seen on a socket. Text and binary travel apart, and binary is never coerced to
 * string: a frame that is not UTF-8 would be destroyed by the conversion, silently. A frame
 * that a named event carried says which one; the transports without names say nothing here.
 * A broker says more of each one, in fields the rest leave out.
 */
export type WsMessage = BrokerMessageFields & SocketFrame;

type SocketFrame =
    | {
          kind: 'text';
          data: string;
          event?: string | undefined;
          replyTo?: string | undefined;
          /** The id the server gave the event: only server-sent events carry one. */
          eventId?: string | undefined;
          /** How many arguments the event carried, when it was not exactly one. */
          args?: number | undefined;
          /** The one argument was a string that also reads as a number, a boolean or a null. */
          asString?: boolean | undefined;
          /** What a GraphQL socket read in the frame: its kind and the operation it belongs to. */
          graphql?: GraphqlEvent | undefined;
      }
    | {
          kind: 'binary';
          data: Uint8Array;
          event?: string | undefined;
          replyTo?: string | undefined;
          /** Bytes are one argument whole: the field exists to be read as absent. */
          args?: undefined;
          /** Bytes are no string: the field exists to be read as absent. */
          asString?: undefined;
          /** A frame that is not text has no GraphQL reading: the field exists to be read as absent. */
          graphql?: undefined;
          /** An event stream is text: the field exists to be read as absent. */
          eventId?: undefined;
      };
