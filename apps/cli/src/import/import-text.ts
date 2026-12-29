import type { Degradation } from '@mandor/interop-core';

import type { Output, Tone } from '../cli/cli-io.js';
import { APP_LABELS } from '../repos/app-names.js';
import type { ImportReport, KeptOut, ReportedEntry } from './import-report.js';
import { keptText } from './kept-text.js';

/** What each class of the plan counts as once it went in, and the tone it is told in. */
const COUNTED = [
    { class: 'add', word: 'added', tone: 'green' },
    { class: 'update', word: 'updated', tone: 'cyan' },
    { class: 'removal', word: 'removed', tone: 'yellow' },
] as const satisfies readonly { class: ReportedEntry['class']; word: string; tone: Tone }[];

/** The reasons of the plan in words; the rest are codes of the format, told by their words. */
const KEPT_OUT_WORDS: Partial<Record<KeptOut, string>> = {
    edited: 'edited since it was last imported: it stays as it is',
    conflict: 'its place holds something that is not from this document',
    'not-pruned': 'no longer in the document: --prune removes it',
};

/** What a write that did not land answers, in words when the import names it. */
const ERROR_WORDS: Partial<Record<string, string>> = {
    'folder-taken': 'a folder made by hand holds its place',
};

/** `bodyModeUnsupported` as `body mode unsupported`: the code reads as what it says. */
function wordsOf(code: string): string {
    return code.replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
}

/** What of the document a class of loss names, after how many it is. */
function namedText({ named, more }: Degradation['values']): string {
    if (named === undefined) {
        return '';
    }

    return more === undefined ? `: ${named}` : `: ${named}; and ${more} more`;
}

function degradationText({ code, values, kept }: Degradation): string {
    const filled = Object.entries(values)
        .filter(([name]) => name !== 'named' && name !== 'more')
        .map(([name, value]) => `${name}: ${value}`);
    const said = filled.length === 0 ? wordsOf(code) : `${wordsOf(code)} (${filled.join(', ')})`;

    return kept === undefined ? `${said}${namedText(values)}` : `${said}: ${keptText(kept)}`;
}

function headerOf(report: ImportReport, output: Output): string {
    const { workspace } = report;
    const verb = report.dryRun ? 'Would import' : 'Imported';
    const where = `${output.paint('bold', workspace.name)} (${APP_LABELS[workspace.app]}) · ${workspace.origin}`;

    return `${verb} "${report.document}" (${report.format}) into ${where}`;
}

/**
 * What the document left as it was: told apart from the classes, after them, and in no color of
 * its own. It is no work done, and it is said only when there was some of it.
 */
function unchangedPart(entries: readonly ReportedEntry[], output: Output): string[] {
    const count = entries.filter(({ outcome }) => outcome === 'unchanged').length;

    return count === 0 ? [] : [output.paint('dim', `${String(count)} unchanged`)];
}

function countsOf(entries: readonly ReportedEntry[], output: Output): string {
    const landed = entries.filter(
        ({ outcome }) => outcome === 'written' || outcome === 'would-write',
    );
    const parts = COUNTED.map(({ class: counted, word, tone }) => {
        const count = landed.filter((entry) => entry.class === counted).length;

        return output.paint(tone, `${String(count)} ${word}`);
    });

    return `  ${[...parts, ...unchangedPart(entries, output)].join(' · ')}`;
}

/** A titled list of entries, each name padded so what is said of them lines up. */
function section(title: string, rows: readonly [string, string][], output: Output): string[] {
    const width = Math.min(40, Math.max(0, ...rows.map(([name]) => name.length)));

    if (rows.length === 0) {
        return [];
    }

    return [
        `  ${title}`,
        ...rows.map(([name, said]) => `    ${name.padEnd(width)}  ${output.paint('dim', said)}`),
    ];
}

/** The parts of an edited entry its document also changed, named after why it stayed out. */
function clashedText(degradations: readonly Degradation[]): string {
    const kept = degradations.find(({ code }) => code === 'keptAsYours')?.kept;

    return kept === undefined ? '' : ` (${keptText(kept)})`;
}

function keptOutRows(entries: readonly ReportedEntry[]): [string, string][] {
    return entries.flatMap(({ name, keptOut, degradations }) =>
        keptOut === undefined
            ? []
            : [
                  [
                      name,
                      `${KEPT_OUT_WORDS[keptOut] ?? wordsOf(keptOut)}${clashedText(degradations)}`,
                  ],
              ],
    );
}

function failedRows(entries: readonly ReportedEntry[]): [string, string][] {
    return entries.flatMap(({ name, error }) =>
        error === undefined ? [] : [[name, ERROR_WORDS[error] ?? error]],
    );
}

function partRows(entries: readonly ReportedEntry[]): [string, string][] {
    return entries
        .filter(({ outcome }) => outcome === 'written' || outcome === 'would-write')
        .flatMap(({ name, degradations }) =>
            degradations.map((each): [string, string] => [name, degradationText(each)]),
        );
}

/** How many scripts of another app go in, and which still name its API. */
function scriptLines({ scripts }: ImportReport, output: Output): string[] {
    if (scripts === undefined) {
        return [];
    }

    const title = scripts.converted
        ? 'Left to convert by hand:'
        : "They use another app's API (--convert-scripts rewrites what it can):";
    const rows = scripts.foreign.map(({ name, uses }): [string, string] => [name, uses.join(', ')]);

    return [
        `  Scripts from another app: ${String(scripts.brought)}. Mandor runs them once you approve them in the app.`,
        ...section(output.paint('yellow', title), rows, output),
    ];
}

function closingLines(report: ImportReport, output: Output): string[] {
    const secrets = report.secretsWithoutValue;
    const lines: string[] = [];

    if (secrets.length > 0) {
        lines.push(`  Secret values left out: ${secrets.join(', ')}. Fill them in Mandor.`);
    }

    if (report.commitError !== undefined) {
        lines.push(
            output.paint('yellow', `  Written, not saved to the history: ${report.commitError}`),
        );
    }

    if (report.dryRun) {
        lines.push(output.paint('dim', '  Nothing was written: --dry-run.'));
    }

    return lines;
}

/** The import told for a person: where it went, how many, and every entry that needs a word. */
export function importText(report: ImportReport, output: Output): string {
    const { entries } = report;
    const lines = [
        headerOf(report, output),
        countsOf(entries, output),
        ...section(output.paint('yellow', 'Kept out:'), keptOutRows(entries), output),
        ...section('Entered in part:', partRows(entries), output),
        ...section(output.paint('red', 'Not written:'), failedRows(entries), output),
        ...scriptLines(report, output),
        ...closingLines(report, output),
    ];

    return `${lines.join('\n')}\n`;
}
