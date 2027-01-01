import { parse, Root } from 'protobufjs';

import { wordsOfThrown } from '../words-of-thrown.js';

import { addBuiltIns, isBuiltIn } from './add-built-in.js';
import type { ContractFile } from './contract-file.js';
import { ContractError } from './contract-error.js';
import { lineOf } from './line-of.js';

/** Reads every file into one root and resolves the names among them. */
export function parseFiles(files: readonly ContractFile[]): Root {
    const root = new Root();
    const paths = files.map((file) => file.path.replaceAll('\\', '/'));
    const builtIns = new Set<string>();

    for (const file of files) {
        const missing = importsOf(root, file).filter((name) => !isProvided(name, paths));

        missing.forEach((name) => {
            requireBuiltIn(name, file);
            builtIns.add(name);
        });
    }

    addBuiltIns(root, builtIns, (name) => isProvided(name, paths));

    return resolved(root, files);
}

function importsOf(root: Root, file: ContractFile): string[] {
    try {
        const result = parse(file.text, root, { alternateCommentMode: true });

        return [...(result.imports ?? []), ...(result.weakImports ?? [])];
    } catch (error) {
        const message = wordsOfThrown(error);
        const line = /\(line (\d+)\)/.exec(message)?.[1];

        throw new ContractError(message.replace(/ \(line \d+\)/, ''), {
            file: file.path,
            line: line === undefined ? undefined : Number(line),
        });
    }
}

/** An import names a file by the tail of its path, as `protoc -I` would find it. */
function isProvided(name: string, paths: readonly string[]): boolean {
    return paths.some((path) => path === name || path.endsWith(`/${name}`));
}

function requireBuiltIn(name: string, file: ContractFile): void {
    if (!isBuiltIn(name)) {
        throw new ContractError(`import "${name}" is missing`, {
            file: file.path,
            line: lineOf(file.text, name),
        });
    }
}

function resolved(root: Root, files: readonly ContractFile[]): Root {
    try {
        root.resolveAll();

        return root;
    } catch (error) {
        const message = wordsOfThrown(error);
        const name = /'(?:extend )?([^']+)'/.exec(message)?.[1];

        throw new ContractError(message, placeOf(files, name));
    }
}

/** The first line that names what could not be resolved, if any writes it whole. */
function placeOf(
    files: readonly ContractFile[],
    name: string | undefined,
): { file?: string; line?: number } {
    for (const file of files) {
        const line = lineOf(file.text, name);

        if (line !== undefined) {
            return { file: file.path, line };
        }
    }

    return {};
}
