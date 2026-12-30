import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { readLocales } from './locale-files.mjs';
import { givenNamesSource, localeSource, registrySource } from './registry-source.mjs';
import { validateResources } from './resource-schema.mjs';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGUAGE_ROOT = join(PACKAGE_ROOT, 'src', 'lang');
const GENERATED_ROOT = join(PACKAGE_ROOT, 'src', 'generated');
const LOCALES_ROOT = join(GENERATED_ROOT, 'locales');

async function syncFile(path, source, check) {
    const expected = await format(source, {
        endOfLine: 'lf',
        parser: 'typescript',
        printWidth: 100,
        singleQuote: true,
        tabWidth: 4,
        trailingComma: 'all',
    });

    if (!check) {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, expected, 'utf8');

        return;
    }

    const current = await readFile(path, 'utf8').catch(() => '');

    if (current !== expected) {
        throw new Error(`${path} is stale; run npm run i18n`);
    }
}

/** The chunk of a language whose folder is gone is not left behind. */
async function dropStale(locales, check) {
    const found = await readdir(LOCALES_ROOT).catch(() => []);
    const stale = found.filter((file) => !locales.has(file.replace(/\.ts$/u, '')));

    if (check && stale.length > 0) {
        throw new Error(`${join(LOCALES_ROOT, stale[0])} is stale; run npm run i18n`);
    }

    await Promise.all(stale.map((file) => rm(join(LOCALES_ROOT, file))));
}

const { locales, namespaces } = await readLocales(LANGUAGE_ROOT);
const check = process.argv.includes('--check');
const sources = [
    ['resources.ts', registrySource(locales, namespaces)],
    ['given-names.ts', givenNamesSource(locales)],
    ...[...locales].map(([language, messages]) => [
        join('locales', `${language}.ts`),
        localeSource(language, messages),
    ]),
];

validateResources(locales);
await dropStale(locales, check);

for (const [file, source] of sources) {
    await syncFile(join(GENERATED_ROOT, file), source, check);
}
