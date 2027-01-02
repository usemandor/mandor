/** The channels of gRPC: the contract of a request and the definitions a workspace keeps. */
export const GRPC_CHANNELS = {
    grpcContract: 'grpc:contract',
    grpcDefinitionList: 'grpc:definition-list',
    grpcDefinitionAdd: 'grpc:definition-add',
    grpcDefinitionRename: 'grpc:definition-rename',
    grpcDefinitionDelete: 'grpc:definition-delete',
} as const;
