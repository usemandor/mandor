import type { Contract } from './contract.js';
import type { ContractFile } from './contract-file.js';

/** Reads a contract from `.proto` texts; the parser is only loaded here, on first use. */
export async function loadProtoContract(files: readonly ContractFile[]): Promise<Contract> {
    const { contractFromProto } = await import('./contract-from-proto.js');

    return contractFromProto(files);
}
