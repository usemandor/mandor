import { parse, type ParseError } from 'jsonc-parser';

import { exactParse } from '../format/exact-parse.js';
import type { InteropModel } from '../ir/interop-document.js';
import { isRecord } from '../ir/is-record.js';

import { type Schema, withReferences } from './schema-walk.js';

/** A model ready to be written: its pointers into itself say whose they are, by its name. */
export type ModelNodes = ReadonlyMap<string, unknown>;

/**
 * What a model says: its text as JSON, or read as the editor writes it, comments and all. One
 * that is no schema either way says its own text.
 */
export function saidByModel(text: string): unknown {
    try {
        return exactParse(text);
    } catch {
        const errors: ParseError[] = [];
        const said: unknown = parse(text, errors, { allowTrailingComma: true });

        return errors.length === 0 ? said : text;
    }
}

/** A pointer into the model itself, its own definitions included. */
function intoItself(reference: string): boolean {
    return reference.startsWith('#/') || reference === '#';
}

function nodeOf({ name, schema, description }: InteropModel): unknown {
    const said = saidByModel(schema);

    if (!isRecord(said)) {
        return typeof said === 'boolean' ? said : {};
    }

    // One with an address of its own reads its pointers from itself, wherever it is written.
    const owned = said['$id'] !== undefined;
    const named = withReferences(
        said,
        (reference) => (!owned && intoItself(reference) ? `${name}${reference}` : reference),
        [],
    );

    return description === undefined || description === '' || named['description'] !== undefined
        ? named
        : { description, ...named };
}

export function modelNodes(models: readonly InteropModel[]): ModelNodes {
    return new Map(models.map((model) => [model.name, nodeOf(model)]));
}

/** The model a reference calls and the steps it takes into it; none when it calls no model. */
export function calledModel(
    reference: string,
    models: ModelNodes,
): { name: string; inside: string } | undefined {
    const [name = '', inside = ''] = reference.split('#');

    return models.has(name) ? { name, inside } : undefined;
}

/** A schema with each reference that calls a model written as `address` says it. */
export function withModelsAt(
    node: Schema,
    models: ModelNodes,
    address: (name: string) => string,
): Schema {
    const written = (reference: string) => {
        const called = calledModel(reference, models);

        return called === undefined ? reference : `${address(called.name)}${called.inside}`;
    };

    return models.size === 0 ? node : withReferences(node, written, []);
}
