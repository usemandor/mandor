// The text of the pull request that carries redrawn pictures: before, after, and the pages that
// show each one, whose words a person reads against them.
import { basename } from 'node:path';

import { pagesShowing } from './used-by.mjs';

/** What tells apart the files of one scene: language, theme and width. */
const VARIANT = /(?:-(?:en|es))?(?:-(?:light|dark))?(?:-\d+)?\.(?:png|webp)$/u;

/** The variant shown of a scene, when it is among the changed ones. */
const SHOWN = /(?:-en-light\.png|-light-2560\.webp|card\.png)$/u;

function byScene(files) {
    const scenes = new Map();

    for (const file of files) {
        const scene = basename(file).replace(VARIANT, '');

        scenes.set(scene, [...(scenes.get(scene) ?? []), file]);
    }

    return [...scenes];
}

function listed(names) {
    return names.map((name) => `\`${name}\``).join(', ');
}

/** A new picture has nothing to stand against, which the empty cell says. */
function sideBySide(file, { repository, before, after, added }) {
    const at = (sha) => `https://raw.githubusercontent.com/${repository}/${sha}/${file}`;
    const old = added.includes(file) ? 'no existía' : `![antes](${at(before)})`;

    return ['| Antes | Después |', '| --- | --- |', `| ${old} | ![después](${at(after)}) |`];
}

function sectionOf([scene, files], asked) {
    const shown = files.find((file) => SHOWN.test(file)) ?? files[0];
    const pages = [...new Set(files.flatMap((file) => pagesShowing(asked.pages, file)))];

    return [
        `### ${scene}`,
        '',
        `Se ve en: ${listed(pages)}`,
        '',
        ...sideBySide(shown, asked),
        '',
        `Cambiaron: ${listed(files.map((file) => basename(file)))}`,
        '',
    ];
}

/**
 * `changed` are the pictures the branch changes against `before`, `added` the ones of them that
 * are new, and `pages` what `readPages` read.
 */
export function bodyOf(asked) {
    return [
        `Capturas rehechas: ${String(asked.changed.length)} archivos cambiaron.`,
        '',
        'Revisa que el texto de cada página siga diciendo lo que se ve.',
        '',
        ...byScene(asked.changed).flatMap((scene) => sectionOf(scene, asked)),
    ].join('\n');
}
