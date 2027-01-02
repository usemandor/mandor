import type { Contract } from '../contract/contract.js';
import { createContract } from '../contract/create-contract.js';
import { rootFromDescriptors } from '../contract/root-from-descriptors.js';
import { wordsOfThrown } from '../words-of-thrown.js';

import { isUnimplemented } from './error-of-end.js';
import { type Descriptors, readDescriptors, type Refusal } from './read-descriptors.js';
import { ReflectionError } from './reflection-error.js';
import type { ReflectionVersion } from './reflection-proto.js';
import { type ReflectionOptions, ReflectionStream } from './reflection-stream.js';

/** A service listed by the server, or asked for by name, that it then does not describe. */
/** A service the contract says nothing about. `denied` is one the server would not describe. */
export type MissingService = { service: string; reason: string; denied?: true };

export type ReflectedContract = {
    contract: Contract;
    /** Listed or asked for, then not described: they are not in the contract. */
    missing: readonly MissingService[];
    version: ReflectionVersion;
};

/** Reads the contract of a server, over `v1` or, only if it has none, `v1alpha`. */
export async function reflect(options: ReflectionOptions): Promise<ReflectedContract> {
    try {
        return await reflectOver(options, 'v1');
    } catch (error) {
        if (!isUnimplemented(error)) {
            throw error;
        }
    }

    return reflectOver(options, 'v1alpha');
}

async function reflectOver(
    options: ReflectionOptions,
    version: ReflectionVersion,
): Promise<ReflectedContract> {
    if (options.signal?.aborted === true) {
        throw new ReflectionError('cancelled', 'the reading was cancelled');
    }

    const stream = new ReflectionStream(options, version);

    try {
        const found = await readDescriptors((request) => stream.ask(request), options.services);
        const contract = contractOf(found);

        return { contract, missing: missingOf(found, contract), version };
    } finally {
        stream.dispose();
    }
}

/** Only those services: a descriptor file may declare others the server does not serve. */
function contractOf({ files, services, withheld }: Descriptors): Contract {
    const listed = new Set(services);
    const contract = createContract(rootOf(files, withheld));

    return { ...contract, services: contract.services.filter(({ name }) => listed.has(name)) };
}

/** Every one of them is in the contract or here, whatever the server sent for it. */
function missingOf({ services, refused }: Descriptors, contract: Contract): MissingService[] {
    const described = new Set(contract.services.map(({ name }) => name));

    return [...new Set(services)]
        .filter((service) => !described.has(service))
        .map((service) => missingService(service, refused.get(service)));
}

function missingService(service: string, refusal: Refusal | undefined): MissingService {
    const reason = refusal?.reason ?? 'the server sent no file that declares it';

    return refusal?.denied === true ? { service, reason, denied: true } : { service, reason };
}

function rootOf(files: Descriptors['files'], withheld: Descriptors['withheld']) {
    try {
        return rootFromDescriptors(files, withheld);
    } catch (error) {
        const names = [...withheld].join(', ');
        const without = names === '' ? '' : ` (the server did not send ${names})`;

        throw new ReflectionError('failed', `${wordsOfThrown(error)}${without}`);
    }
}
