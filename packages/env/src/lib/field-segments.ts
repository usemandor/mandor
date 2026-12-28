import type { RequestLine } from '@mandor/schema';
import type { InputSegment } from '@mandor/ui';
import {
    pathPlaceholderSpotsOf,
    templateStretches,
    type PathSpot,
    type TemplateTone,
    type VariableScope,
} from '@mandor/vars';

import { pathToneOf } from './path-field.js';

/** How a tone of the template is painted in a field: plain text earns no tone at all. */
const TONES: Record<TemplateTone, InputSegment['tone']> = {
    plain: undefined,
    known: 'resolved',
    empty: 'empty',
    missing: 'missing',
    open: 'open',
};

/** A plain stretch with the path names that stand inside it cut out as tokens of their own. */
function withParams(
    text: string,
    start: number,
    spots: readonly PathSpot[],
    rows: readonly RequestLine[],
): InputSegment[] {
    const segments: InputSegment[] = [];
    let done = 0;

    for (const { name, from, to } of spots) {
        if (from < start || to > start + text.length) {
            continue;
        }

        segments.push({ text: text.slice(done, from - start) });
        segments.push({
            text: text.slice(from - start, to - start),
            tone: pathToneOf(rows, name),
            param: name,
        });
        done = to - start;
    }

    segments.push({ text: text.slice(done) });

    return segments.filter((segment) => segment.text !== '');
}

/**
 * The segments of the template as the scope paints them: a name some level declares with a
 * value comes out resolved, one declared blank comes out empty, and a name nobody declared
 * anywhere comes out missing. The scope is the one main sends with, so the tone is the truth.
 * A url handed with the rows of its path also paints its names, in the tones of the variables.
 */
export function fieldSegments(
    template: string,
    scope: VariableScope,
    path?: readonly RequestLine[],
): InputSegment[] {
    const spots = path === undefined ? [] : pathPlaceholderSpotsOf(template);
    let start = 0;

    return templateStretches(template, scope).flatMap((stretch) => {
        const from = start;

        start += stretch.text.length;

        if (path !== undefined && stretch.tone === 'plain') {
            return withParams(stretch.text, from, spots, path);
        }

        return {
            text: stretch.text,
            tone: TONES[stretch.tone],
            ...(stretch.name === undefined ? {} : { name: stretch.name }),
        };
    });
}
