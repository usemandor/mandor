import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function readJson(path) {
    return JSON.parse(await readFile(path, 'utf8'));
}

/** The Codicons of the installed package: each drawing with all its names, its tags and its use. */
export async function readCodiconCatalogue(providerRoot) {
    const mapping = await readJson(join(providerRoot, 'src/template/mapping.json'));
    const metadata = await readJson(join(providerRoot, 'src/template/metadata.json'));

    return Object.values(mapping).map((names) => {
        const entries = names.flatMap((name) => metadata[name] ?? []);

        return {
            names,
            tags: entries.flatMap((entry) => entry.tags ?? []),
            description: entries[0]?.description ?? '',
        };
    });
}
