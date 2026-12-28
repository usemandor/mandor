import { parseArgs } from 'node:util';

import { commaListOf, listOf, textOf } from '../cli/option-value.js';
import { UsageError } from '../cli/usage-error.js';
import { usageOf } from '../cli/usage-of.js';

const OPTIONS = {
    id: { type: 'string' },
    env: { type: 'string' },
    var: { type: 'string', multiple: true },
    file: { type: 'string', multiple: true },
    'body-file': { type: 'string' },
    tags: { type: 'string', multiple: true },
    'exclude-tags': { type: 'string', multiple: true },
    bail: { type: 'boolean' },
    strict: { type: 'boolean' },
    'no-scripts': { type: 'boolean' },
    insecure: { type: 'boolean' },
    cacert: { type: 'string', multiple: true },
    json: { type: 'boolean' },
    reporter: { type: 'string', multiple: true },
    out: { type: 'string' },
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

/** What `mandor run` was asked: what to run, against what, and where to tell it. */
export type RunOptions = {
    address: string | null;
    id: string | null;
    env: string | null;
    vars: string[];
    /** `<field>=<path>` of the files of form fields, as written. */
    files: string[];
    /** The file of a binary body, as written. */
    bodyFile: string | null;
    /** Run only the requests that wear one of these tags; empty runs them all. */
    tags: string[];
    /** Leave out the requests that wear one of these tags. */
    excludeTags: string[];
    bail: boolean;
    /** A request no test checked fails on a status of 400 and up, and on errors of GraphQL. */
    strict: boolean;
    scripts: boolean;
    /** Send without verifying the certificate of the server. */
    insecure: boolean;
    /** PEM files of authorities to trust beside the bundled ones, as written. */
    cacerts: string[];
    /** The run as one JSON document on stdout, for a program, and no terminal report. */
    json: boolean;
    reporters: string[];
    out: string | null;
    repos: string[];
    origin: string | null;
    help: boolean;
};

/** Reads the arguments of `mandor run`; anything node does not take is a command written wrong. */
export function runOptions(args: readonly string[]): RunOptions {
    const { values, positionals } = usageOf(() =>
        parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true }),
    );
    const [address, ...extra] = positionals;

    if (extra.length > 0) {
        throw new UsageError(
            `run takes one address, not ${String(positionals.length)}: quote one that has spaces.`,
        );
    }

    if (values.strict === true && values['no-scripts'] === true) {
        throw new UsageError(
            '--strict checks requests no test verifies; --no-scripts turns the tests off. Use one.',
        );
    }

    return {
        address: textOf(address),
        id: textOf(values.id),
        env: textOf(values.env),
        vars: listOf(values.var),
        files: listOf(values.file),
        bodyFile: textOf(values['body-file']),
        tags: commaListOf(values.tags),
        excludeTags: commaListOf(values['exclude-tags']),
        bail: values.bail === true,
        strict: values.strict === true,
        scripts: values['no-scripts'] !== true,
        insecure: values.insecure === true,
        cacerts: listOf(values.cacert),
        json: values.json === true,
        reporters: commaListOf(values.reporter),
        out: textOf(values.out),
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        help: values.help === true,
    };
}
