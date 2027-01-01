/** What no main has a use for as it starts: the window's libraries. */
const NEITHER_MAIN = [
    '@grpc/grpc-js',
    'acorn',
    'graphql-language-service',
    'protobufjs',
    'react',
    'react-i18next',
    'vscode-languageserver-types',
];

/** What the main of each app must not load as it starts, by the folder of the app. */
export const OFF_START = {
    // Realtime asks `graphql`, `mqtt` and `undici` for part of what it does, and `tough-cookie`
    // for nothing.
    async: [...NEITHER_MAIN, 'graphql', 'mqtt', 'tldts', 'tough-cookie', 'undici'],
    sync: NEITHER_MAIN,
};

/** The package a module or an import that stays outside the bundle belongs to. */
function packageOf(id) {
    const [first, second] = id.replaceAll('\\', '/').split('node_modules/').at(-1).split('/');

    return first.startsWith('@') ? `${first}/${second}` : first;
}

/** The chunk and every one it imports outright, with what they import from outside the bundle. */
function startOf(bundle, fileName, found = { chunks: new Map(), outside: new Set() }) {
    const chunk = bundle[fileName];

    if (chunk === undefined) {
        found.outside.add(fileName);

        return found;
    }

    if (!found.chunks.has(fileName)) {
        found.chunks.set(fileName, chunk);
        chunk.imports.forEach((imported) => startOf(bundle, imported, found));
    }

    return found;
}

/** The packages whose code a chunk carries: a module shaken out whole leaves none. */
function carriedBy({ modules }) {
    return Object.entries(modules)
        .filter(([id, { renderedLength }]) => renderedLength > 0 && id.includes('node_modules'))
        .map(([id]) => packageOf(id));
}

/**
 * Fails the build of main when the file it starts from loads one of `libraries` outright: each
 * takes memory and time from every launch. Main reaches them through `import()`, or not at all.
 *
 * @param {string} entry the name of the chunk main starts from
 * @param {readonly string[]} libraries
 */
export function keptOffStart(entry, libraries) {
    return {
        name: 'mandor:kept-off-start',
        apply: 'build',
        generateBundle: {
            order: 'post',
            handler(_options, bundle) {
                const start = Object.values(bundle).find(
                    (chunk) => chunk.isEntry && chunk.name === entry,
                );
                const { chunks, outside } = startOf(bundle, start.fileName);
                const loaded = new Set([
                    ...[...outside].map(packageOf),
                    ...[...chunks.values()].flatMap(carriedBy),
                ]);
                const early = libraries.filter((library) => loaded.has(library));

                if (early.length > 0) {
                    this.error(
                        `main loads at start what it has to leave for later: ${early.join(', ')}`,
                    );
                }
            },
        },
    };
}
