/** The name an import of one namespace of one language takes: `esAsync`, `ptBRAsync`. */
function importIdentifier(language, namespace) {
    const [first, ...rest] = `${language}-${namespace}`.split('-');

    return `${first}${rest.map((part) => `${part[0].toUpperCase()}${part.slice(1)}`).join('')}`;
}

function quoted(values) {
    return values.map((value) => `'${value}'`).join(', ');
}

/**
 * The registry: what the code is typed by, taken from English as types alone, and one chunk per
 * language that is loaded only when that language is the one being read.
 */
export function registrySource(locales, namespaces) {
    const languages = [...locales.keys()];
    const imports = namespaces.map(
        (namespace) =>
            `import type ${importIdentifier('en', namespace)} from '../lang/en/${namespace}.json';`,
    );
    const said = namespaces.map((namespace) => {
        const messages = `typeof ${importIdentifier('en', namespace)}`;

        return `    ${namespace}: ${namespace === 'errors' ? `Said<${messages}>` : messages};`;
    });
    const loaders = languages.map(
        (language) => `    '${language}': () => import('./locales/${language}.js'),`,
    );

    return [
        `import type { ErrorCode } from '@mandor/ipc';`,
        '',
        ...imports,
        '',
        '/** Every error code main sends has its message. */',
        'type Said<Messages extends Record<ErrorCode, string>> = Messages;',
        '',
        '/** What English says: the keys a call site names are typed by it. */',
        'export type EnResource = {',
        ...said,
        '};',
        '',
        `export const DEFAULT_LANGUAGE = 'en';`,
        `export const DEFAULT_NAMESPACE = 'shell';`,
        `export const LANGUAGE_CODES = [${quoted(languages)}] as const;`,
        `export const NAMESPACES = [${quoted(namespaces)}] as const;`,
        '',
        'export type Language = (typeof LANGUAGE_CODES)[number];',
        'export type MessageNamespace = (typeof NAMESPACES)[number];',
        '',
        '/** The chunk of each language: nothing of it is in memory until it is asked for. */',
        'export const LOCALE_LOADERS: Record<Language, () => Promise<{ readMessages: () => object }>> = {',
        ...loaders,
        '};',
        '',
    ].join('\n');
}

/**
 * The chunk of one language. It holds the files as text and parses them at each call, so whoever
 * lets the messages go frees them: a module object would stay for as long as the process.
 */
export function localeSource(language, namespaces) {
    const names = [...namespaces.keys()];
    const imports = names.map(
        (namespace) =>
            `import ${importIdentifier(language, namespace)} from '../../lang/${language}/${namespace}.json?raw';`,
    );
    const entries = names.map(
        (namespace) =>
            `        ${namespace}: JSON.parse(${importIdentifier(language, namespace)}) as object,`,
    );

    return [
        '// Every program that follows the import of this chunk type-checks it, and has to be told',
        '// what the bundler answers `?raw` with.',
        '// eslint-disable-next-line @typescript-eslint/triple-slash-reference',
        `/// <reference path="../../raw-messages.d.ts" />`,
        ...imports,
        '',
        `/** The texts of \`${language}\` by namespace, a fresh copy at each call. */`,
        'export function readMessages(): object {',
        '    return {',
        ...entries,
        '    };',
        '}',
        '',
    ].join('\n');
}

/** The names the app gives a saved example, in every language: an export reads them all. */
export function givenNamesSource(locales) {
    const names = [...locales.values()]
        .map((namespaces) => namespaces.get('requests')?.newExample)
        .filter((name) => name !== undefined);

    return [
        '/**',
        ' * The names the app gives a saved example on its own, in every language it speaks: nobody wrote',
        ' * them, so an export never takes one for what an answer is. A workspace keeps the one of the',
        ' * language it was saved in.',
        ' */',
        `export const GIVEN_EXAMPLE_NAMES: readonly string[] = ${JSON.stringify(names)};`,
        '',
    ].join('\n');
}
