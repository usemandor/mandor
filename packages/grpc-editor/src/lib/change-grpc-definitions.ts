import type { ErrorCode, Result } from '@mandor/ipc';
import { fireAndForget } from '@mandor/shell';

import { bumpGrpcDefinitions } from './grpc-contract-store.js';
import { grpcErrorDetail } from './grpc-error-detail.js';

/**
 * Runs a change to the definitions of a workspace: once it lands, every request that reads one
 * reads it again; a failure is told in the words of its code and changes nothing else.
 */
export function changeGrpcDefinitions<T>(
    pending: Promise<Result<T>>,
    fail: (code: ErrorCode, detail?: string) => void,
    then?: (value: T) => void,
): void {
    fireAndForget(
        pending.then((result) => {
            if (!result.ok) {
                const { code, message } = result.error;

                fail(code, grpcErrorDetail(code, message));

                return;
            }

            bumpGrpcDefinitions();
            then?.(result.value);
        }),
    );
}
