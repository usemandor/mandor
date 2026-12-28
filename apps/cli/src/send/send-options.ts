import { parseArgs } from 'node:util';

import { listOf, textOf } from '../cli/option-value.js';
import { usageOf } from '../cli/usage-of.js';

const OPTIONS = {
    workspace: { type: 'string' },
    env: { type: 'string' },
    var: { type: 'string', multiple: true },
    json: { type: 'boolean' },
    out: { type: 'string' },
    save: { type: 'string' },
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

/** What `mandor send` was asked: the options of Mandor, and the curl behind them. */
export type SendOptions = {
    /** The words after the options of Mandor, as the shell split them. */
    command: string[];
    /** Whether a `--` ended the options of Mandor: all that follows is of curl. */
    separated: boolean;
    workspace: string | null;
    env: string | null;
    vars: string[];
    json: boolean;
    out: string | null;
    save: string | null;
    repos: string[];
    origin: string | null;
    help: boolean;
};

function isOption(name: string): name is keyof typeof OPTIONS {
    return Object.hasOwn(OPTIONS, name);
}

/** curl has a `--json` and a `--help` of its own; no other option of Mandor is one of curl. */
const OF_CURL_TOO: ReadonlySet<string> = new Set(['json', 'help']);

/** The option of Mandor a word of the curl is, written `--env` or `--env=Local`; else null. */
export function strayOption(word: string): string | null {
    const [name = ''] = word.slice(2).split('=', 1);
    const stray = word.startsWith('--') && isOption(name) && !OF_CURL_TOO.has(name);

    return stray ? `--${name}` : null;
}

/** How many words from this one are an option of Mandor; none where the curl starts. */
function takenBy(word: string): number {
    if (word === '-h') {
        return 1;
    }

    const [name = ''] = word.slice(2).split('=', 1);

    if (!word.startsWith('--') || !isOption(name)) {
        return 0;
    }

    return OPTIONS[name].type === 'boolean' || word.includes('=') ? 1 : 2;
}

/** Cuts the arguments where the curl starts: at the first word that is no option of Mandor. */
function cut(args: readonly string[]): {
    options: string[];
    command: string[];
    separated: boolean;
} {
    let at = 0;

    while (at < args.length) {
        const taken = takenBy(args[at] ?? '');

        if (taken === 0) {
            break;
        }

        at += taken;
    }

    // A `--` says that what follows is the curl, whatever it looks like.
    const separated = args[at] === '--';
    const after = at + Number(separated);

    return { options: args.slice(0, at), command: args.slice(after), separated };
}

/**
 * Reads the arguments of `mandor send`. The options of Mandor come first, since curl has its own
 * `--json` and more: everything from the first word Mandor does not take is the curl.
 */
export function sendOptions(args: readonly string[]): SendOptions {
    const { options, command, separated } = cut(args);
    const { values } = usageOf(() =>
        parseArgs({ args: options, options: OPTIONS, allowPositionals: false, strict: true }),
    );

    return {
        command,
        separated,
        workspace: textOf(values.workspace),
        env: textOf(values.env),
        vars: listOf(values.var),
        json: values.json === true,
        out: textOf(values.out),
        save: textOf(values.save),
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        help: values.help === true,
    };
}
