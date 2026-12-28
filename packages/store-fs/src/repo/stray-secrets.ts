import { basename, join } from 'node:path';
import { parseAllDocuments } from 'yaml';

import { marksASecret } from './marks-a-secret.js';
import { readAnyText } from './read-any-text.js';

/** What a hand, a tool or an agent writes to say yes: anything else under `secret` is no mark. */
const YES: ReadonlySet<string> = new Set(['true', 'yes', 'on', '1']);

/** Failures of a read that say there is no file there to commit: a folder stands at the path. */
const NO_FILE: ReadonlySet<string> = new Set(['EISDIR', 'ENOTDIR']);

/** Whether what stands under `secret` marks the variable. */
export function saysSecret(secret: unknown): boolean {
    return YES.has(String(secret).toLowerCase());
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

function isTypedSecret(variable: unknown): boolean {
    if (!isRecord(variable)) {
        return false;
    }

    const { secret, value } = variable;
    const written = value !== undefined && value !== null && value !== '';

    return written && saysSecret(secret);
}

/** A file whose name says it is JSON, with whatever a copy tacks on. */
const JSON_NAME = /\.json[c5]?(?![a-z0-9])/i;

/**
 * The documents a file holds, or `undefined` when it does not read as what its name says. JSON is
 * never read as YAML, which takes the comment above a value, and the value with it, as one text;
 * and a file that reads as nothing but text has not been read.
 */
function documentsOf(path: string, text: string): unknown[] | undefined {
    const documents = JSON_NAME.test(basename(path)) ? jsonIn(text) : yamlIn(text);

    return documents?.some(isRecord) === true ? documents : undefined;
}

function jsonIn(text: string): unknown[] | undefined {
    try {
        return [JSON.parse(text) as unknown];
    } catch {
        return undefined;
    }
}

function yamlIn(text: string): unknown[] | undefined {
    try {
        // `<<` applied: whoever merges a secret and its value in has written both.
        const documents = [parseAllDocuments(text, { merge: true })].flat();

        if (documents.some((document) => document.errors.length > 0)) {
            return undefined;
        }

        return documents.map((document): unknown => document.toJS());
    } catch {
        return undefined;
    }
}

/** Everything a document holds, at any depth, each thing once: an anchor may lead back to itself. */
function nodesOf(document: unknown): ReadonlySet<unknown> {
    const nodes = new Set([document]);

    for (const node of nodes) {
        if (isRecord(node)) {
            Object.values(node).forEach((child) => nodes.add(child));
        }
    }

    return nodes;
}

function listsTypedSecret(node: unknown): boolean {
    const variables = isRecord(node) ? node['variables'] : undefined;

    return isRecord(variables) && Object.values(variables).some(isTypedSecret);
}

/**
 * Where a file that does not read is still taken at its mark: the places that keep secrets, and any
 * file whose name says it is data, whatever a copy or an editor tacks on (`.yaml~`, `.json.bak`).
 */
function isJudgedByMark(path: string): boolean {
    const folders = path.toLowerCase().split('/').slice(0, -1);
    const name = basename(path).toLowerCase();
    const inPlace = folders.includes('environments') || name.startsWith('globals');

    return inPlace || /\.(ya?ml|json[c5]?)(?![a-z0-9])/.test(name);
}

/**
 * Whether a text holds the value of a secret, wherever it came from: one that lists a variable
 * with a value marked secret does, in whatever folder `path` puts it and however deep the list
 * sits; one that does not read is judged by its mark alone (see `isJudgedByMark`).
 */
export function textHoldsSecret(path: string, text: string): boolean {
    if (!marksASecret(text)) {
        return false;
    }

    const documents = documentsOf(path, text);

    if (documents === undefined) {
        return isJudgedByMark(path);
    }

    return documents.some((document) => [...nodesOf(document)].some(listsTypedSecret));
}

/**
 * Whether a file that is neither an environment nor the globals may be committed: a copy made by
 * hand, the backup an editor leaves, a file an agent writes. None that holds the value of a
 * secret (see `textHoldsSecret`) is. The file itself is never touched.
 */
export async function strayHoldsNoSecretValue(root: string, path: string): Promise<boolean> {
    try {
        const text = await readAnyText(join(root, path));

        return text === null || !textHoldsSecret(path, text);
    } catch (error) {
        return error instanceof Error && 'code' in error && NO_FILE.has(String(error.code));
    }
}

/** The name a file that was held back carries, or `''` when it has none or does not read. */
export async function strayName(root: string, path: string): Promise<string> {
    const text = await readAnyText(join(root, path)).catch(() => null);
    const [first] = documentsOf(path, text ?? '') ?? [];
    const name = isRecord(first) ? first['name'] : undefined;

    return typeof name === 'string' ? name : '';
}
