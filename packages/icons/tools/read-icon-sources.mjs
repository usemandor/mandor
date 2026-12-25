import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkCodiconPriority } from './check-codicon-priority.mjs';
import { checkIconStandard } from './check-icon-standard.mjs';
import { readCodiconCatalogue } from './read-codicon-catalogue.mjs';

const PROVIDER = '@vscode/codicons';
const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function sha256Of(content) {
    return createHash('sha256').update(content).digest('hex');
}

async function readIntention(name, entry, root, providerRoot) {
    const { source } = entry;
    const cited = source.origin === 'codicons' ? `${source.id}.svg` : source.file;
    const path =
        source.origin === 'codicons' ? join(providerRoot, 'src/icons', cited) : join(root, cited);

    if (source.origin === 'derived' && !/^codicons:[a-z0-9-]+$/.test(source.base ?? '')) {
        throw new Error(`${name}: derivative without a codicons:<id> base`);
    }

    let svg;

    try {
        svg = await readFile(path, 'utf8');
    } catch {
        throw new Error(`${name}: the source ${cited} is not there`);
    }

    if (sha256Of(svg) !== source.sha256) {
        throw new Error(`${name}: sha256 does not match the cited source`);
    }

    return { ...entry, svg };
}

/** What a drawing that is not a Codicon owes: that none served, and the standard they keep. */
function checkOwnDrawing(name, { source, svg }, catalogue) {
    if (source.origin === 'codicons') {
        return;
    }

    checkCodiconPriority(name, source, catalogue);
    checkIconStandard(name, svg, { ownWeight: source.ownWeight === true });
}

/**
 * Reads the manifest and returns each intent with the bytes of its source: the pinned provider
 * must be the installed one, each hash must match what is cited, each derivative must declare
 * its base, and each drawing that is not a Codicon must say why none serves and keep their
 * standard. Anything that does not add up fails with the name of the intent.
 */
export async function readIconSources(options = {}) {
    const root = options.packageRoot ?? packageRoot;
    const providerRoot = options.providerRoot ?? join(root, '../../node_modules', PROVIDER);
    const manifest = JSON.parse(await readFile(join(root, 'icon-sources.json'), 'utf8'));

    if (manifest.provider.package !== PROVIDER) {
        throw new Error(`provider ${manifest.provider.package}, expected ${PROVIDER}`);
    }

    const providerManifest = JSON.parse(await readFile(join(providerRoot, 'package.json'), 'utf8'));

    if (providerManifest.version !== manifest.provider.version) {
        throw new Error(
            `pinned provider ${manifest.provider.version}, installed ${providerManifest.version}`,
        );
    }

    const catalogue = await readCodiconCatalogue(providerRoot);
    const intentions = {};

    for (const [name, entry] of Object.entries(manifest.intentions)) {
        intentions[name] = await readIntention(name, entry, root, providerRoot);
        checkOwnDrawing(name, intentions[name], catalogue);
    }

    return { provider: manifest.provider, intentions };
}
