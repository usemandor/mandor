/** Why a server or proxy address cannot be used. The address is not repeated: it may carry a password. */
export class GrpcUrlError extends Error {
    constructor(reason: string) {
        super(reason);
        this.name = 'GrpcUrlError';
    }
}
