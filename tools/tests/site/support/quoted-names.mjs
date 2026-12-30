// What the pages of the apps quote in bold, held against what the window can say.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../../../..');

/** The parts of the manual that tell what to click; the CLI and the reference quote no window. */
const SECTIONS = ['apps', 'realtime', 'request', 'start'];

/** A text of the window with a value in it has to say this much of its own to be recognised. */
const LITERAL_LETTERS = 3;

const HOLE = /\{\{[^}]*\}\}|<[^>]*>/u;

function leavesOf(node) {
    return typeof node === 'string' ? [node] : Object.values(node).flatMap(leavesOf);
}

/** Every text the window has in one language. */
export async function textsOf(language) {
    const folder = join(ROOT, 'packages/i18n/src/lang', language);
    const files = await readdir(folder);
    const read = await Promise.all(files.map((file) => readFile(join(folder, file), 'utf8')));

    return read.flatMap((text) => leavesOf(JSON.parse(text)));
}

/** The names a page quotes: what it sets in bold, as a reader sees it. */
export function quotedIn(html) {
    return [...html.matchAll(/<strong>([\s\S]*?)<\/strong\s*>/gu)].map(([, inner]) =>
        inner
            .replace(/<[^>]+>/gu, '')
            .replace(/&amp;/gu, '&')
            .replace(/\s+/gu, ' ')
            .trim(),
    );
}

function escaped(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/** What stands before the first value or clause of a text: "Runs" in "Runs {{name}}". */
function headOf(text) {
    return text.split(/\{\{|<|, /u)[0].replace(/[\s:·(]+$/u, '');
}

/** The shape of a text with values in it, when enough of it is its own words. */
function shapeOf(text) {
    const parts = text.split(new RegExp(HOLE, 'gu'));
    const literal = parts.join('').trim().length;

    if (parts.length === 1 || literal <= LITERAL_LETTERS) {
        return [];
    }

    return [new RegExp(`^${parts.map(escaped).join('.+?')}$`, 'u')];
}

/** Says whether a quoted name is something those texts can put on the screen. */
export function knownBy(texts) {
    const whole = new Set([...texts, ...texts.map(headOf)]);
    const shapes = texts.flatMap(shapeOf);

    return (name) => whole.has(name) || shapes.some((shape) => shape.test(name));
}

/** Every name quoted by the pages of the apps in one language, with the page that quotes it. */
export async function quotedByPages(language) {
    const found = [];

    for (const section of SECTIONS) {
        const folder = join(ROOT, 'site/docs/pages', language, section);

        for (const file of await readdir(folder)) {
            const html = await readFile(join(folder, file), 'utf8');

            found.push(...quotedIn(html).map((name) => ({ name, page: `${section}/${file}` })));
        }
    }

    return found;
}
