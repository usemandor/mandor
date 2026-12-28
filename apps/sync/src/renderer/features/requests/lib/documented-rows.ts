import {
    exampleKeys,
    requestResponses,
    type FolderChainLevel,
    type ResponseExample,
} from '@mandor/schema';
import { namedRefsIn } from '@mandor/validate';

import type {
    DocumentedGroup,
    DocumentedRow,
} from '../../../response/documented/documented-responses.js';
import { bodyShownOf } from './example-body-shown.js';
import { exampleLanguageOf } from './example-language.js';
import { exampleTone } from './example-tone.js';

type Asking = Parameters<typeof requestResponses>[1];

function rowOf(example: ResponseExample, key: string, off: boolean): DocumentedRow {
    const language = exampleLanguageOf(example.contentType);

    return {
        body: bodyShownOf(example.body, language),
        example,
        key,
        language,
        model: namedRefsIn(example.schema ?? '')[0],
        off,
        tone: exampleTone(example.status),
    };
}

/** The responses written on the request itself. */
export function ownRows(examples: readonly ResponseExample[]): DocumentedRow[] {
    const keys = exampleKeys(examples);

    return examples.map((example, at) => rowOf(example, keys[at] ?? '', false));
}

/** The rows of one level, of those the request has nothing of its own in place of. */
function groupOf(
    level: FolderChainLevel,
    handed: ReadonlySet<ResponseExample>,
    applying: ReadonlySet<ResponseExample>,
): DocumentedGroup {
    const path = 'path' in level.place ? level.place.path : null;
    const responses = level.settings.responses ?? [];
    const keys = exampleKeys(responses);
    const rows = responses.flatMap((example, at) =>
        handed.has(example)
            ? [rowOf(example, `${path ?? ''}:${keys[at] ?? ''}`, !applying.has(example))]
            : [],
    );

    return { key: path ?? '', name: level.name, path, rows };
}

/** What each level hands down to the request, and which of it the request set aside. */
export function inheritedGroups(
    chain: readonly FolderChainLevel[],
    request: Asking,
): DocumentedGroup[] {
    const taken = (asking: Asking): Set<ResponseExample> =>
        new Set(requestResponses(chain, asking).map(({ example }) => example));
    // Without what it set aside: those rows stay, faint.
    const handed = taken({ examples: request.examples });
    const applying = taken(request);

    return chain
        .map((level) => groupOf(level, handed, applying))
        .filter((group) => group.rows.length > 0);
}
