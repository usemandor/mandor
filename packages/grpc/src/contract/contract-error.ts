/** A `.proto` that cannot be turned into a contract, and where it fails. */
export class ContractError extends Error {
    readonly file: string | undefined;
    readonly line: number | undefined;

    constructor(message: string, at: { file?: string | undefined; line?: number | undefined }) {
        const place = [at.file, at.line === undefined ? undefined : `line ${String(at.line)}`];
        const where = place.filter((part) => part !== undefined).join(', ');

        super(where === '' ? message : `${where}: ${message}`);

        this.name = 'ContractError';
        this.file = at.file;
        this.line = at.line;
    }
}
