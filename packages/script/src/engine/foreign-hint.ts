import type { Dialect, ForeignUse } from '../dialects/dialect.js';
import type { ScriptRunOutput } from '../contract/script-run.js';

const UNDEFINED_NAME = /'(\w+)' is not defined$/u;

const APP_NAMES: Readonly<Record<Dialect, string>> = {
    bruno: 'Bruno',
    cryptojs: 'CryptoJS',
    insomnia: 'Insomnia',
    node: 'Node',
    postman: 'Postman',
};

/** The app `name` belongs to where the script uses it as such, or none. */
function appOf(name: string, source: string, uses: readonly ForeignUse[]): string | undefined {
    const root = new RegExp(`^${name}\\b`, 'u');
    const use = uses.find(({ from }) => root.test(source.slice(from)));

    return use === undefined ? undefined : APP_NAMES[use.dialect];
}

/** A message that says a name is not defined, with whose it is and how to convert the script. */
function hinted(message: string, source: string, uses: readonly ForeignUse[]): string {
    const name = UNDEFINED_NAME.exec(message)?.[1];
    const app = name === undefined ? undefined : appOf(name, source, uses);

    if (app === undefined) {
        return message;
    }

    return `${message}. It is the API of ${app}: convert the script with the bulb of the script editor in the Mandor app, or by hand (SCRIPTS.md)`;
}

/** Whether something of the run failed on a name that is not defined. */
function failsOnAName({ error, tests }: ScriptRunOutput): boolean {
    const messages = [error?.message, ...tests.map((test) => test.message)];

    return messages.some((message) => message !== undefined && UNDEFINED_NAME.test(message));
}

/**
 * A script of Postman, Insomnia or Bruno that was not converted fails on the first of its names,
 * which where nobody sees the editor, as in the CLI, says nothing of what to do. The script is
 * read for it, and what reads it is loaded, only once it has failed that way.
 */
export async function withForeignHint(
    output: ScriptRunOutput,
    source: string,
): Promise<ScriptRunOutput> {
    if (!failsOnAName(output)) {
        return output;
    }

    const { foreignUsesOf } = await import('../dialects/translate-script.js');
    const uses = foreignUsesOf(source);
    const { error, tests } = output;
    const told = {
        ...output,
        tests: tests.map((test) =>
            test.message === undefined
                ? test
                : { ...test, message: hinted(test.message, source, uses) },
        ),
    };

    if (error?.errorName !== 'ReferenceError') {
        return told;
    }

    return { ...told, error: { ...error, message: hinted(error.message, source, uses) } };
}
