import type { FileDescriptor } from '../contract/file-descriptor.js';

import { decodeFile } from './decode-file.js';
import { ReflectionError } from './reflection-error.js';
import type { ReflectionAnswer, ReflectionRequest } from './reflection-proto.js';

/** Far above any real API: a server that never stops naming imports is cut here. */
const MAX_FILES = 2000;

export type Descriptors = {
    services: readonly string[];
    files: readonly FileDescriptor[];
    /** What the server said of each service it gave no file for. */
    refused: ReadonlyMap<string, Refusal>;
    /** Imports the server was asked for and did not send. */
    withheld: ReadonlySet<string>;
};

/** Why no file came. `denied` is a server that will not say, not one that has no such service. */
export type Refusal = { reason: string; denied: boolean };

/** The gRPC status of a symbol the server does not have. */
const NOT_FOUND = 5;

type Ask = (request: ReflectionRequest) => Promise<ReflectionAnswer>;

/** What has arrived: each file by its name, and the services they declare. */
type Held = { files: Map<string, FileDescriptor>; declared: Set<string> };

/**
 * Asks for the services, their files and every file those import. With `named`, those are the
 * services and the server is never asked for its list.
 */
export async function readDescriptors(ask: Ask, named?: readonly string[]): Promise<Descriptors> {
    const held: Held = { files: new Map(), declared: new Set() };
    const { files } = held;
    const refused = new Map<string, Refusal>();
    const withheld = new Set<string>();
    const services = named ?? (await listedServices(ask));

    for (const service of services) {
        // One file declares many services: a round trip for each would add up.
        if (held.declared.has(service)) {
            continue;
        }

        const refusal = keep(held, await ask({ fileContainingSymbol: service }));

        if (refusal !== undefined) {
            refused.set(service, refusal);
        }
    }

    // A Map also visits what is added to it while it is being walked.
    for (const file of files.values()) {
        await readImports(ask, file, held, withheld);
    }

    return { services, files: [...files.values()], refused, withheld };
}

/** Every service but reflection itself, which is how this is being asked. */
async function listedServices(ask: Ask): Promise<string[]> {
    const answer = await ask({ listServices: '*' });
    const list = answer.listServicesResponse;

    if (list === undefined) {
        const reason = answer.errorResponse?.errorMessage ?? 'the server did not list its services';

        throw new ReflectionError('failed', reason);
    }

    return list.service
        .map((entry) => entry.name)
        .filter((name) => !name.startsWith('grpc.reflection.'));
}

/** Adds the files of an answer; returns why when it brought none. */
function keep(held: Held, answer: ReflectionAnswer): Refusal | undefined {
    const sent = answer.fileDescriptorResponse?.fileDescriptorProto ?? [];

    for (const file of sent.map(decodeFile)) {
        held.files.set(file.name, file);
        declare(held.declared, file);
    }

    if (held.files.size > MAX_FILES) {
        throw new ReflectionError('failed', `the server sent over ${String(MAX_FILES)} files`);
    }

    return sent.length > 0 ? undefined : refusalOf(answer);
}

function refusalOf({ errorResponse }: ReflectionAnswer): Refusal {
    const reason = errorResponse?.errorMessage ?? 'the server sent no descriptor';
    const denied = errorResponse !== undefined && errorResponse.errorCode !== NOT_FOUND;

    return { reason, denied };
}

/** The full names of the services of a file, as a server lists them. */
function declare(declared: Set<string>, file: FileDescriptor): void {
    const prefix = file.package === '' ? '' : `${file.package}.`;

    for (const { name } of file.service) {
        declared.add(`${prefix}${name}`);
    }
}

async function readImports(
    ask: Ask,
    file: FileDescriptor,
    held: Held,
    withheld: Set<string>,
): Promise<void> {
    for (const name of file.dependency) {
        if (held.files.has(name) || withheld.has(name)) {
            continue;
        }

        keep(held, await ask({ fileByFilename: name }));

        if (!held.files.has(name)) {
            withheld.add(name);
        }
    }
}
