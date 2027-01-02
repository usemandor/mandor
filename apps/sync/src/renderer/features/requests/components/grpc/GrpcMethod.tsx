import { GrpcElsewhere, GrpcMethodPicker } from '@mandor/grpc-editor';
import type { GrpcMethodView } from '@mandor/ipc';
import {
    GRPC_REQUEST_ITEM_KIND,
    type GrpcBlock,
    type SendableItem,
    type SendableOf,
} from '@mandor/schema';

import { useRequestGrpcContract } from '../../hooks/useRequestGrpcContract.js';
import { requestPartsOf } from '../../lib/request-parts.js';

type GrpcMethodProps = {
    request: SendableItem;
    resource: string;
    /** What changed in the gRPC block, whole: the owner decides how and when it is written. */
    onChange: (changes: { grpc: GrpcBlock }) => void;
};

/** The kinds a request of Request does not send: they stay open, which is Realtime's. */
const STAYS_OPEN: ReadonlySet<GrpcMethodView['kind']> = new Set(['bidi', 'client']);

/** The method of a gRPC request, where the verb of HTTP stands; nothing for another kind. */
export function GrpcMethod({ onChange, request, resource }: GrpcMethodProps) {
    if (request.kind !== GRPC_REQUEST_ITEM_KIND) {
        return null;
    }

    return <GrpcRequestMethod onChange={onChange} request={request} resource={resource} />;
}

function GrpcRequestMethod({
    onChange,
    request,
    resource,
}: GrpcMethodProps & { request: SendableOf<'grpc'> }) {
    const contract = useRequestGrpcContract(resource, request);

    return (
        <GrpcElsewhere value={STAYS_OPEN}>
            <GrpcMethodPicker
                block={request.grpc}
                contract={contract}
                onChange={(changes) => {
                    onChange({ grpc: { ...request.grpc, ...changes } });
                }}
                workspaceId={requestPartsOf(resource)?.workspaceId ?? ''}
            />
        </GrpcElsewhere>
    );
}
