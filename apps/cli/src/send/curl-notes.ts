import { win32 } from 'node:path';

import type { CurlFile } from '@mandor/codegen';
import type { CurlInvalidReason, CurlNotice } from '@mandor/schema';

type Named = (subject: string) => string;

/** Why a command is not sent at all. */
const INVALID: Record<CurlInvalidReason, Named> = {
    notCurl: () => 'That is no curl command.',
    noUrl: () => 'The command has no url to send to.',
    syntax: () => 'The command cannot be read as shell text: check its quotes.',
    missingArgument: (option) => `The option ${option} takes a value and has none.`,
    notACall: () => 'The command calls nothing.',
};

/** What a command said that is not followed, by what it names. Never the value of a credential. */
const NOTICES: Record<CurlNotice['code'], Named> = {
    dataFile: (path) => `The body file ${path} is not read: it is left out.`,
    dataFileCopy: (name) => `The body is the file ${name}: a request keeps no file.`,
    formFileCopy: (name) => `The form sends the file ${name}: a request keeps no file.`,
    formFileContent: (field) => `The field ${field} reads its text from a file: it is left out.`,
    formPartName: (field) => `The field ${field} loses its filename=.`,
    formPartHeaders: (field) => `The field ${field} loses its headers=.`,
    formPartEncoder: (field) => `The field ${field} loses its encoder=.`,
    cookieFile: (path) => `The cookie file ${path} is not read.`,
    headerFile: (path) => `The header file ${path} is not read.`,
    headerKept: (header) => `curl leaves out the header ${header}; Mandor still sends it.`,
    unsupportedOption: (option) => `The option ${option} is not followed by Mandor.`,
    unknownOption: (option) => `The option ${option} is not known and is ignored.`,
    extraUrl: (url) => `Only the first url is sent; ${url} is ignored.`,
    moreCommands: () => 'Only the first command is read.',
    comment: () => 'The text after # is ignored.',
    mixedBody: () => 'The command has a form and data: the form is sent.',
    settingOutOfRange: (option) => `The value of ${option} is out of range and is ignored.`,
};

export function invalidText(reason: CurlInvalidReason, subject = ''): string {
    return INVALID[reason](subject);
}

export function noticeText({ code, subject = '' }: CurlNotice): string {
    return NOTICES[code](subject);
}

/** What `@-` reads, which has no name to say. */
const NO_FILE: ReadonlyMap<string, string> = new Map([['-', 'what comes from stdin']]);

/** A file of the command that a saved request does not keep, by its name and never its path. */
export function unsavedText({ field, path }: CurlFile): string {
    const what = NO_FILE.get(path) ?? `the file ${win32.basename(path)}`;
    const where = field === null ? 'the data' : `the field ${field}`;

    return `Not saved: ${what} of ${where}.`;
}
