import type { FileDescriptor } from '../contract/file-descriptor.js';

import { decodeFile } from './decode-file.js';
import { ReflectionError } from './reflection-error.js';
import type { ReflectionAnswer, ReflectionRequest } from './reflection-proto.js';

/** Far above any real API: a server that never stops naming imports is cut here. */
const MAX_FILES = 2000;

/** A service the server lists and then does not describe. */
export type MissingService = { service: string; reason: string };

export type Descriptors = {
    services: readonly string[];
    files: readonly FileDescriptor[];
    missing: readonly MissingService[];
    /** Imports the server was asked for and did not send. */
    withheld: ReadonlySet<string>;
};

type Ask = (request: ReflectionRequest) => Promise<ReflectionAnswer>;

/** Asks for the services, their files and every file those import. */
export async function readDescriptors(ask: Ask): Promise<Descriptors> {
    const files = new Map<string, FileDescriptor>();
    const missing: MissingService[] = [];
    const withheld = new Set<string>();
    const services = await listedServices(ask);

    for (const service of services) {
        const refused = keep(files, await ask({ fileContainingSymbol: service }));

        if (refused !== undefined) {
            missing.push({ service, reason: refused });
        }
    }

    // A Map also visits what is added to it while it is being walked.
    for (const file of files.values()) {
        await readImports(ask, file, files, withheld);
    }

    return { services, files: [...files.values()], missing, withheld };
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
function keep(files: Map<string, FileDescriptor>, answer: ReflectionAnswer): string | undefined {
    const sent = answer.fileDescriptorResponse?.fileDescriptorProto ?? [];

    for (const file of sent.map(decodeFile)) {
        files.set(file.name, file);
    }

    if (files.size > MAX_FILES) {
        throw new ReflectionError('failed', `the server sent over ${String(MAX_FILES)} files`);
    }

    return sent.length > 0
        ? undefined
        : (answer.errorResponse?.errorMessage ?? 'the server sent no descriptor');
}

async function readImports(
    ask: Ask,
    file: FileDescriptor,
    files: Map<string, FileDescriptor>,
    withheld: Set<string>,
): Promise<void> {
    for (const name of file.dependency) {
        if (files.has(name) || withheld.has(name)) {
            continue;
        }

        keep(files, await ask({ fileByFilename: name }));

        if (!files.has(name)) {
            withheld.add(name);
        }
    }
}
