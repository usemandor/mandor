import { scanTemplate } from '@mandor/schema';

import { isRecord } from '../ir/is-record.js';
import { splitUrl } from './split-url.js';

type Write = (text: string) => string;

/** The names the path rows of a request carry: a `{{name}}` of the path with one is a param. */
function rowNamesOf(rows: unknown): Set<unknown> {
    return new Set((Array.isArray(rows) ? rows : []).filter(isRecord).map(({ key }) => key));
}

/** Where the path ends in what a url says after its head. */
function pathEndOf(tail: string): number {
    const end = tail.search(/[?#]/u);

    return end === -1 ? tail.length : end;
}

/**
 * The url with what comes after its head written, save the `{{name}}` of its path that has a row:
 * that one is a parameter of the document, and a value written over it would leave the row naming
 * nothing. `kept` are the names left that way.
 *
 * The head is what the servers of a document are made of, with a value for each environment:
 * written here, the path of the base would move into every path and the servers would lose names.
 */
export function writtenAfterHead(
    url: string,
    write: Write,
    tellHead: Write,
    rows: unknown,
): { url: string; kept: ReadonlySet<string> } {
    const { head } = splitUrl(url);
    const tail = url.slice(head.length);
    const end = pathEndOf(tail);
    const named = rowNamesOf(rows);
    const kept = new Set<string>();
    let written = '';
    let done = 0;

    // Nothing of it is written: it is handed over so the names no server resolves are told.
    tellHead(head);

    for (const each of scanTemplate(tail)) {
        if ('name' in each && each.index < end && named.has(each.name)) {
            const placeholder = `{{${each.name}}}`;

            kept.add(each.name);
            written += `${write(tail.slice(done, each.index))}${placeholder}`;
            done = each.index + placeholder.length;
        }
    }

    return { url: `${head}${written}${write(tail.slice(done))}`, kept };
}

/**
 * The rows of the path with the value of its variable as the example of each one that holds
 * none: what the path no longer says is said by its parameter.
 */
export function withExamplesOfKept(
    rows: unknown,
    kept: ReadonlySet<string>,
    write: Write,
): unknown {
    if (!Array.isArray(rows) || kept.size === 0) {
        return rows;
    }

    return rows.map((row: unknown) => {
        if (!isRecord(row) || row['value'] !== '' || !kept.has(String(row['key']))) {
            return row;
        }

        const placeholder = `{{${String(row['key'])}}}`;
        const value = write(placeholder);

        return value === placeholder ? row : { ...row, value };
    });
}
