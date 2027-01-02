import { createContext } from 'react';

/** Who wrote a list of events: a server of events, or the answer of a gRPC call. */
export type EventSource = 'call' | 'stream';

/** Whose events the answer on screen lists; a body of events outside an answer is a stream's. */
export const EventSourceContext = createContext<EventSource>('stream');
