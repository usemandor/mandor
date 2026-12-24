import { openInComposer } from '../composer/open-in-composer.js';

/** Opens an operation of the collection on a GraphQL connection, if one takes it. */
export function openOperationInComposer(resource: string): boolean {
    return openInComposer('operation', resource);
}
