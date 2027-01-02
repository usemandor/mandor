import type { MessageFields } from './message-fields.js';

/** One reusable message of the collection, for a call of a gRPC connection. */
export type GrpcMessageItem = MessageFields & {
    /** `package.Service/Method`; absent until somebody picks one. */
    method?: string | undefined;
};
