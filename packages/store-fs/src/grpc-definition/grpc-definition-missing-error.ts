/** The definition asked for is not in the workspace. */
export class GrpcDefinitionMissingError extends Error {
    constructor(readonly id: string) {
        super(`There is no gRPC definition ${id}`);
        this.name = 'GrpcDefinitionMissingError';
    }
}
