/**
 * Which system runs a case is written on its title. Linux runs them all; macOS and Windows run
 * only the ones tagged `@sistema`, so a case that leans on the system and says nothing is never
 * checked there. One tagged `@medida` measures the machine and needs it to itself.
 */

import { e2eCases } from './e2e-cases.mjs';
import { excused } from './policy.mjs';

const KNOWN_TAGS = new Set(['sistema', 'medida']);

/** A pattern written one way of saying it per line. */
function anyOf(...ways) {
    return new RegExp(ways.map((way) => way.source).join('|'), 'u');
}

/** What a case does that answers differently from one system to another. */
const SYSTEM_TELLS = [
    {
        what: 'the clipboard',
        pattern: anyOf(/\bclipboard\.(?:read|write)\w*\(/u, /\bclipboardText\b/u),
    },
    {
        what: 'the store of secrets',
        pattern: anyOf(
            /safeStorage|getSelectedStorageBackend/u,
            /'Secret variable'|\bgiveTheSecret\(/u,
        ),
    },
    { what: 'the menu of the app', pattern: /getApplicationMenu|\bMenu\.buildFromTemplate/u },
    {
        what: 'a key that changes with the system',
        pattern: anyOf(
            // Select-all is left out: it is how a test empties a field, not what it checks.
            /ControlOrMeta\+(?!a['`])/u,
            /['`](?:Control|Meta)\+|\.down\(['`](?:Control|Meta)/u,
            /['`](?:End|Home|F\d\d?)['`]|\b(?:CARET_KEYS|SUGGEST_KEY)\b/u,
        ),
    },
    {
        what: 'files that change under the app',
        pattern: anyOf(
            /\b(?:bringToFront|rewriteOnDisk|startOutsideApp)\(/u,
            /\b(?:aChangesTheUrl|aWritesTheRequest)\(|\boutside\.\w+\(/u,
            /writeFile\([^;]*\.replace\(/u,
            /emit\('focus'\)|new Event\('focus'\)/u,
        ),
    },
    {
        what: 'a second start of the app',
        pattern: anyOf(/\b(?:reopen|relaunch)\w*\(/u, /\bapp\.close\(\)[\s\S]*\blaunch\w*\(/u),
    },
    {
        what: 'a dialog of the system',
        pattern: /showOpenDialog|showSaveDialog|\bpickFile\(|MANDOR_OPEN_DIR/u,
    },
    {
        what: 'the size of the window',
        pattern: /\b(?:setSize|setContentSize|setBounds|maximize|sizeWindow)\(/u,
    },
];

const MEASURES = anyOf(
    /getAppMetrics|HeapProfiler|takeHeapSnapshot|memoryUsage/u,
    /\b(?:settledMemory|memoryAfterGc|expectBackAfterRounds)\b/u,
    /\b(?:measureBurst|measureStarts|cpuPercentAtRest)\b/u,
);

function tagsOf(title) {
    return new Set([...title.matchAll(/(?<=^|\s)@(\w+)/gu)].map((match) => match[1]));
}

function unknownTags(tags) {
    return [...tags]
        .filter((tag) => !KNOWN_TAGS.has(tag))
        .map((tag) => `is tagged @${tag}, which no run selects: it is @sistema or @medida.`);
}

/** A measured case runs on Linux alone, which is what its tag says. */
function untold(found, tags, lines) {
    const tells = SYSTEM_TELLS.filter(({ pattern }) => pattern.test(found.code));
    const placed = tags.has('sistema') || tags.has('medida');

    if (placed || tells.length === 0 || excused(lines, found.line, 'system-policy')) {
        return [];
    }

    return [
        `leans on ${tells.map(({ what }) => what).join(' and ')} and is not tagged @sistema, so ` +
            'macOS and Windows never run it. Tag its title, or say why above it: ' +
            '`// system-policy: <reason>`.',
    ];
}

function unweighed(found, tags) {
    if (tags.has('medida') || !MEASURES.test(found.code)) {
        return [];
    }

    return [
        'measures memory, CPU or start time and is not tagged @medida, so it shares the ' +
            'machine with other cases and reads their weight.',
    ];
}

function caseProblems(found, lines) {
    const tags = tagsOf(found.title);

    return [...unknownTags(tags), ...untold(found, tags, lines), ...unweighed(found, tags)];
}

function fileProblems(file) {
    const lines = file.text.split('\n');

    return e2eCases(file.text).flatMap((found) =>
        caseProblems(found, lines).map(
            (problem) => `${file.path}:${String(found.line + 1)}: ${problem}`,
        ),
    );
}

/** @param {readonly import('./test-files.mjs').TestFile[]} files */
export function e2eTagProblems(files) {
    return files.filter((file) => file.runner === 'e2e').flatMap(fileProblems);
}
