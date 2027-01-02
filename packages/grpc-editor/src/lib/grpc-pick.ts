import type { GrpcMethodView } from '@mandor/ipc';
import type { GrpcBlock } from '@mandor/schema';
import { createContext } from 'react';

/** What choosing a method reads and writes: a request holds it, and so does a connection. */
export type GrpcPick = Pick<GrpcBlock, 'definition' | 'message' | 'method'>;

/** The kinds of method the app mounting the picker does not send; the list says who does. */
export const GrpcElsewhere = createContext<ReadonlySet<GrpcMethodView['kind']>>(new Set());
