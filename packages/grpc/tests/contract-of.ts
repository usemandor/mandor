import { contractFromProto } from '../src/contract/contract-from-proto.js';
import type { Contract } from '../src/contract/contract.js';
import type { ContractFile } from '../src/contract/contract-file.js';

/** A contract from one proto3 file, without its header lines. */
export function contractOf(body: string, ...more: ContractFile[]): Contract {
    const text = `syntax = "proto3";\npackage t;\n${body}`;

    return contractFromProto([{ path: 't.proto', text }, ...more]);
}

/** The fields the reader sees set after the message went over the wire. */
export function roundTrip(contract: Contract, name: string, json: unknown): unknown {
    const bytes = contract.encode(name, JSON.stringify(json));

    return contract.decode(name, bytes, { includeDefaults: false });
}
