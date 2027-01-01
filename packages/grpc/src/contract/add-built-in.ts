import { common, parse, type Root } from 'protobufjs';
import api from 'protobufjs/google/protobuf/api.json' with { type: 'json' };
import descriptor from 'protobufjs/google/protobuf/descriptor.json' with { type: 'json' };
import sourceContext from 'protobufjs/google/protobuf/source_context.json' with { type: 'json' };
import type from 'protobufjs/google/protobuf/type.json' with { type: 'json' };

import { addAbsent } from './add-absent.js';
import { GOOGLE_API } from './google/google-api.js';
import { GOOGLE_RPC } from './google/google-rpc.js';
import { GOOGLE_TYPE } from './google/google-type.js';

/** The Google files a contract may import without bringing them: `.proto` text, or parsed. */
const BUILT_IN: Readonly<Record<string, unknown>> = {
    ...common,
    ...GOOGLE_API,
    ...GOOGLE_RPC,
    ...GOOGLE_TYPE,
    'google/protobuf/api.proto': api,
    'google/protobuf/descriptor.proto': descriptor,
    'google/protobuf/source_context.proto': sourceContext,
    'google/protobuf/type.proto': type,
};

/** What a parsed file imports; a `.proto` text says it itself. */
const NEEDS: Readonly<Record<string, readonly string[]>> = {
    'google/protobuf/api.proto': ['google/protobuf/type.proto'],
    'google/protobuf/type.proto': [
        'google/protobuf/any.proto',
        'google/protobuf/source_context.proto',
    ],
};

export function isBuiltIn(name: string): boolean {
    return name.startsWith('google/') && Object.hasOwn(BUILT_IN, name);
}

/**
 * Adds the files asked for, and the built-in ones they import in turn, but never one the person
 * brought: theirs wins.
 */
export function addBuiltIns(
    root: Root,
    names: Iterable<string>,
    isBrought: (name: string) => boolean = () => false,
): void {
    const pending = new Set(names);

    // A Set visits what is added to it while it is being walked.
    for (const name of pending) {
        const needs = isBrought(name) ? [] : addBuiltIn(root, name);

        for (const needed of needs) {
            pending.add(needed);
        }
    }
}

function addBuiltIn(root: Root, name: string): readonly string[] {
    const file = BUILT_IN[name];

    if (typeof file === 'string') {
        return parse(file, root).imports ?? [];
    }

    const { nested } = structuredClone(file) as { nested: Parameters<Root['addJSON']>[0] };

    addAbsent(root, nested);

    return NEEDS[name] ?? [];
}
