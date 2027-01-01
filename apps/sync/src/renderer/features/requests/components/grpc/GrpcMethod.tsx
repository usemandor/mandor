import { GRPC_REQUEST_ITEM_KIND, type SendableItem } from '@mandor/schema';

import { GrpcMethodPicker, type GrpcMethodPickerProps } from './GrpcMethodPicker.js';

type GrpcMethodProps = Omit<GrpcMethodPickerProps, 'request'> & { request: SendableItem };

/** The method of a gRPC request, where the verb of HTTP stands; nothing for another kind. */
export function GrpcMethod({ onChange, request, resource }: GrpcMethodProps) {
    if (request.kind !== GRPC_REQUEST_ITEM_KIND) {
        return null;
    }

    return <GrpcMethodPicker onChange={onChange} request={request} resource={resource} />;
}
