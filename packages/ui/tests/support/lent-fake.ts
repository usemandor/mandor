import { vi } from 'vitest';

import type { EditorLent } from '../../src/editor/editor-lent.js';
import type { EditorReference } from '../../src/editor/editor-reference.js';
import type { LentContext } from '../../src/editor/lent-rows.js';

/** Texts kept by name, as a document calls them. */
export const LENT_TEXTS: Readonly<Record<string, string>> = {
    Address: '{\n  "type": "object",\n  "properties": {\n    "city": { "type": "string" }\n  }\n}',
    Client: '{\n  "type": "object",\n  "properties": {\n    "home": { "$ref": "Address" }\n  }\n}',
    Money: '{"type": "number"}',
    Node: '{\n  "type": "object",\n  "properties": {\n    "child": { "$ref": "Node" }\n  }\n}',
    Long: `{\n${Array.from({ length: 20 }, (_, at) => `  "f${String(at)}": true`).join(',\n')}\n}`,
};

/** Every `$ref` of a text, with a warning on the names nothing is kept under. */
export function lentCalls(text: string): EditorReference[] {
    return [...text.matchAll(/"\$ref"\s*:\s*("([^"]*)")/gu)].map((match) => {
        const [whole, quoted = '', name = ''] = match;
        const from = match.index + whole.length - quoted.length;

        return {
            from,
            name,
            note: name in LENT_TEXTS ? 'shop' : 'gone',
            to: from + quoted.length,
            error: name in LENT_TEXTS ? undefined : `No ${name}`,
            missing: !(name in LENT_TEXTS),
        };
    });
}

export function lentContextOf(
    open: readonly string[] = [],
    changes: Partial<LentContext> = {},
): LentContext {
    return {
        textOf: (name) => LENT_TEXTS[name],
        callsOf: lentCalls,
        isOpen: (key, whole) => whole || open.includes(key),
        showsAll: () => false,
        tabSize: 2,
        ...changes,
    };
}

export function fakeLent(changes: Partial<EditorLent> = {}): EditorLent {
    return {
        callsOf: lentCalls,
        labels: {
            hide: (name) => `Close ${name}`,
            more: (count) => `Show ${String(count)} more`,
            show: (name) => `View ${name}`,
        },
        onOpen: vi.fn(),
        textOf: (name) => LENT_TEXTS[name],
        watch: () => vi.fn(),
        ...changes,
    };
}
