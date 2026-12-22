import { success, type Err, type Result } from '@mandor/ipc';
import type { ZodType } from 'zod';

import { activeRepo } from '../origin/active-repo.js';
import { checkedRequest, type ToldAt } from './checked-request.js';
import { failureOf } from './failure-of.js';

/**
 * The three steps every handler that touches the disk of the active origin takes before it does
 * any work: check what the renderer sent, find out where the work lives, and turn whatever the
 * store threw into a refusal that crosses the bridge. Written once so an area of six channels
 * reads as six lines of intent instead of six copies of the same preamble. A channel whose
 * faults mean something else than the default says so in `onError`, and one whose refusals at a
 * place are the person's to fix names them in `told`. `run` also gets the id of the origin it
 * started in: by the time it is done the window may be in another.
 */
export function rootedHandler<Input, Value>(
    schema: ZodType<Input>,
    run: (root: string, input: Input, origin: string) => Promise<Value>,
    onError: (error: unknown) => Err = failureOf,
    told: readonly ToldAt[] = [],
): (raw: unknown) => Promise<Result<Value>> {
    return async (raw) => {
        const request = checkedRequest(schema, raw, told);

        if (!request.ok) {
            return request;
        }

        const repo = activeRepo();

        if (!repo.ok) {
            return repo;
        }

        try {
            return success(await run(repo.value.root, request.value, repo.value.id));
        } catch (error) {
            return onError(error);
        }
    };
}
