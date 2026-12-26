import { readFileSync } from 'node:fs';

/** The version the manifest of a plugin states, as the checkout of the release has it. */
export function pluginStatedIn(file) {
    return { file, version: JSON.parse(readFileSync(file, 'utf8')).version };
}

/**
 * Claude Code keeps who installed a plugin on the version its manifest states, and reads it from
 * `main`. A release of what the plugin starts therefore goes out only once `main` states its
 * version: the workflow cannot write it, since nothing lands on `main` without a pull request.
 */
export function refuseStalePlugin(plugin, version) {
    if (plugin !== undefined && plugin.version !== version) {
        throw new Error(
            `${plugin.file} states version ${plugin.version} and this release is ${version}: set it to ${version} in a pull request, merge it and run the release again.`,
        );
    }
}
