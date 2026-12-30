import { graphqlErrorsOf } from '@mandor/graphql';
import type { ActivityRecord } from '@mandor/transport-async';

type Kind = NonNullable<ActivityRecord['graphql']>['message'];

/** A `next` answers an operation with a response body, which may carry its errors. */
function carriesErrors(data: string): boolean {
    const { payload } = JSON.parse(data) as { payload?: unknown };

    return graphqlErrorsOf(JSON.stringify(payload ?? null)) !== null;
}

/** How each frame that answers an operation says the server refused it. */
const REFUSALS: Partial<Record<Kind, (data: string) => boolean>> = {
    error: () => true,
    next: carriesErrors,
};

/** Whether this frame is the server refusing an operation, whole or in part. */
export function refusesOperation({ direction, data, graphql }: ActivityRecord): boolean {
    if (direction !== 'in' || graphql === undefined) {
        return false;
    }

    return REFUSALS[graphql.message]?.(data) === true;
}
