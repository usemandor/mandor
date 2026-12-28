import type { ErrorCode } from '@mandor/ipc';
import type { ResponseExample } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';

import { acceptInherited } from '../lib/accept-inherited.js';
import { addExample } from '../lib/add-example.js';

type WriteOwn = {
    /** Writes on the request a copy of an inherited response, and opens it. */
    write: (example: ResponseExample) => void;
    /** The same with what came taken as what it expects. */
    accept: (...taken: Parameters<typeof acceptInherited>) => void;
    /** Says why a write was refused, when it was. */
    told: (code: ErrorCode | null) => void;
};

/** The writes a request makes of its own from what a level above hands down. */
export function useWriteOwn(resource: string): WriteOwn {
    const tell = useFailureToast();

    function told(code: ErrorCode | null): void {
        if (code !== null) {
            tell(code);
        }
    }

    return {
        accept: (...taken) => {
            fireAndForget(acceptInherited(...taken).then(told));
        },
        told,
        write: (example) => {
            fireAndForget(
                addExample(resource, example).then(({ code }) => {
                    told(code);
                }),
            );
        },
    };
}
