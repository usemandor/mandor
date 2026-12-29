import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = new Map();

function namespace(language, name) {
    const path = resolve('packages', 'i18n', 'src', 'lang', language, `${name}.json`);

    if (!read.has(path)) {
        read.set(path, JSON.parse(readFileSync(path, 'utf8')));
    }

    return read.get(path);
}

/**
 * The text the window shows for a key, in the language of the picture: a scene names what it
 * clicks as the catalogue does, so one scene drives both languages and a renamed key fails here.
 */
export function wordsIn(language) {
    return (key) => {
        const [name, ...path] = key.split(':');
        const text = path
            .join(':')
            .split('.')
            .reduce((node, part) => node?.[part], namespace(language, name));

        if (typeof text !== 'string') {
            throw new Error(`No text for "${key}" in "${language}"`);
        }

        return text;
    };
}
