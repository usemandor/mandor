import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import graphql from 'highlight.js/lib/languages/graphql';
import http from 'highlight.js/lib/languages/http';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

/* The colouring of the code, done when the site is built: the browser is served it finished. */

/** Shell, with the flags of a command told apart: they are what a reader looks for. */
function shell(highlighter) {
    const grammar = bash(highlighter);
    const flag = { scope: 'attr', match: /(?<=\s)--?[a-z][\w-]*/iu };

    return { ...grammar, contains: [flag, ...grammar.contains] };
}

for (const [name, grammar] of Object.entries({
    bash: shell,
    graphql,
    http,
    javascript,
    json,
    python,
    xml,
    yaml,
})) {
    hljs.registerLanguage(name, grammar);
}

const CODE = /<code class="language-(?<language>[a-z]+)">(?<source>[\s\S]*?)<\/code>/gu;

/** The entities a page writes in a block, or the highlighter writes for it. */
const ENTITIES = {
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&#x27;': "'",
    '&amp;': '&',
};

export function decoded(text) {
    return text.replace(/&(?:lt|gt|quot|#39|#x27|amp);/gu, (entity) => ENTITIES[entity]);
}

/** Each block that names its language, coloured; the text it holds is the text it held. */
export function coloured(html) {
    return html.replace(CODE, (...match) => {
        const { language, source } = match.at(-1);
        const { value } = hljs.highlight(decoded(source), { language });

        return `<code class="language-${language}">${value}</code>`;
    });
}

/** A block of code, or a piece of code inside a line; a formatter may break its tags. */
const BLOCK_OR_INLINE = /(?<block><pre\b[\s\S]*?<\/pre>)|<code\s*>(?<inline>[^<]*)<\/code\s*>/gu;

/** A word that a line could break after its hyphen, short enough to be kept whole. */
const HYPHENATED = /(?<![^\s])(?=[^\s]{2,32}(?![^\s]))[^\s]*-[^\s]*/gu;

/** `--permission` is one word: a line does not end at its hyphens. */
export function unbroken(html) {
    return html.replace(BLOCK_OR_INLINE, (...match) => {
        const { block, inline } = match.at(-1);
        const words = (text) => text.replace(HYPHENATED, '<span class="word">$&</span>');

        return block ?? `<code>${words(inline)}</code>`;
    });
}
