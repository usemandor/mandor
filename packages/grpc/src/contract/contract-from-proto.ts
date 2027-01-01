import type { Contract } from './contract.js';
import type { ContractFile } from './contract-file.js';
import { createContract } from './create-contract.js';
import { parseFiles } from './parse-files.js';

export function contractFromProto(files: readonly ContractFile[]): Contract {
    return createContract(parseFiles(files));
}
