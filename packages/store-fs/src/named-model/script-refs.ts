import { refCallIn } from '@mandor/validate';

function field(value: unknown, key: string): unknown {
    return (value as Record<string, unknown> | null | undefined)?.[key];
}

/**
 * The places of the scripts of a file that write a call to a model. Their text is searched and
 * never run nor read as code, so a name a script builds is not found.
 */
export function scriptRefsIn(file: unknown, name: string): string[] {
    const scripts = Object.entries(Object(field(file, 'scripts')) as Record<string, unknown>);

    return scripts
        .filter(([, script]) => refCallIn(String(field(script, 'source')), name) !== undefined)
        .map(([event]) => `/scripts/${event}/source`);
}
