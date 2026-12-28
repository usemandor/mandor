import { type ScalarTag, stringify } from 'yaml';

import { ExactNumber } from './exact-number.js';

/** A long number is written with its digits, as the plain number it is. */
const LONG_NUMBER: ScalarTag = {
    identify: (value) => value instanceof ExactNumber,
    default: true,
    tag: 'tag:yaml.org,2002:float',
    resolve: (text) => new ExactNumber(text),
    stringify: ({ value }) => String(value),
};

/**
 * The document as the text that travels: YAML, the shape the AsyncAPI documents people read and
 * review come in. No wrapping — a wrapped value turns one edited field into a multi-line diff —
 * and two spaces of indent, the same the workspace files are written with.
 */
export function documentYamlOf(document: unknown): string {
    return stringify(document, { lineWidth: 0, indent: 2, customTags: [LONG_NUMBER] });
}
