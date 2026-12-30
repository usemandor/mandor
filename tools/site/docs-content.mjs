import { withHelps } from './docs-cli.mjs';
import { coloured, decoded, unbroken } from './docs-code.mjs';
import { withTools } from './docs-tools.mjs';
import { escapeHtml } from './page-source.mjs';

/** The only gaps a page of the documentation has: any other `{{name}}` is a variable of Mandor. */
const GAP = /\{\{(?<name>docs|assets|site|contract|revision)\}\}/gu;

const HEADING = /<h(?<level>[23])(?<attrs>[^>]*)>(?<inner>[\s\S]*?)<\/h\k<level>>/gu;
const TABLE = /<table class="options"[\s\S]*?<\/table>/gu;
const COLUMN = /<th\b[^>]*>(?<inner>[\s\S]*?)<\/th>/gu;
const ROW = /<tr\b[\s\S]*?<\/tr>/gu;
const PRE = /<pre\b[\s\S]*?<\/pre>/gu;

/** A tag that ends a word: the text on its two sides is two words. */
const BLOCK =
    /<\/?(?:p|li|ol|ul|tr|td|th|table|thead|tbody|h[1-6]|div|pre|figure|figcaption|aside|br)\b[^>]*>/giu;

const SHOT = /<figure class="shot">[\s\S]*?<\/figure>/gu;
const PICTURE = /<picture>[\s\S]*?<\/picture>/u;

/** Where one cell or item ends and the next begins, and one row and the next. */
const CELLS = /<\/(?:t[dh]|li)>\s*(?=<(?:t[dh]|li)\b)/giu;
const ROWS = /<\/tr>\s*(?:<\/t(?:head|body)>\s*<t(?:head|body)>\s*)?(?=<tr\b)/giu;

const LINK_ICON =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6.5 9.5l3-3M7 4.5l1-1a3 3 0 014.5 4.5l-1 1M9 11.5l-1 1A3 3 0 013.5 8l1-1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

/** What a piece of markup says, as one line of text. */
export function textOf(html) {
    const text = html
        .replace(CELLS, ' · ')
        .replace(ROWS, ' | ')
        .replace(BLOCK, ' ')
        .replace(/<[^>]+>/gu, '');

    return decoded(text).replace(/\s+/gu, ' ').trim();
}

/**
 * A screenshot in both themes, each a link to its own file at full size: no script, and the one of
 * the theme on screen is the one that is shown and the only one the browser asks for.
 */
function enlarged(figure, words) {
    const [image] = /<img[^>]*>/u.exec(figure);
    const light = /\ssrc="(?<at>[^"]+)"/u.exec(image).groups.at;
    const dark = /<source[^>]*?\ssrcset="(?<at>[^"]+)"/u.exec(figure).groups.at;
    const alt = /\salt="(?<text>[^"]*)"/u.exec(image).groups.text;
    const label = `${escapeHtml(words.fullSize)}: ${alt}`;
    const links = [
        ['for-light', light],
        ['for-dark', dark],
    ].map(
        ([scheme, at]) =>
            `<a class="full ${scheme}" href="${at}" aria-label="${label}">${image.replace(light, at)}</a>`,
    );

    return figure.replace(PICTURE, links.join(''));
}

/** Each cell told its column, which a narrow window writes beside it when the rows stack. */
function labelled(table) {
    const columns = [...table.matchAll(COLUMN)].map(({ groups }) => textOf(groups.inner));
    const rows = table.replace(ROW, (row) => {
        let at = 0;

        return row.replace(/<td\b/gu, () => `<td data-label="${escapeHtml(columns[at++] ?? '')}"`);
    });

    return `<div class="table-wrap">${rows}</div>`;
}

function headingOf({ level, attrs, inner }, { words, name }) {
    const id = /\bid="(?<id>[^"]+)"/u.exec(attrs)?.groups.id;

    if (id === undefined) {
        throw new Error(`${name}: the heading "${textOf(inner)}" has no id to link to.`);
    }

    const label = escapeHtml(`${words.anchor}: ${textOf(inner)}`);

    return `<h${level}${attrs}>${inner} <a class="anchor" href="#${id}" aria-label="${label}">${LINK_ICON}</a></h${level}>`;
}

/**
 * The page cut at its headings, each piece with the text under it: what the search finds and
 * what the index of the page lists.
 */
function sectionsOf(body) {
    const marks = [...body.matchAll(HEADING)].map((match) => ({
        level: Number(match.groups.level),
        id: /\bid="(?<id>[^"]+)"/u.exec(match.groups.attrs)?.groups.id,
        heading: textOf(match.groups.inner),
        start: match.index,
        end: match.index + match[0].length,
    }));
    const first = { level: 1, id: null, heading: null, start: 0, end: 0 };
    const all = [first, ...marks];

    return all.map(({ level, id, heading, end }, index) => ({
        level,
        id,
        heading,
        text: textOf(body.slice(end, all[index + 1]?.start)),
    }));
}

/**
 * The body of a page as it is served: its gaps filled, every heading with a link to itself,
 * tables and blocks of code ready for a narrow window; beside it, its sections.
 */
export function contentOf(source, { gaps, words, name, reference }) {
    const filled = source.replace(GAP, (gap, key) => gaps[key]);
    const body = withHelps(withTools(filled, { ...reference, words: words.tool, name }));
    const sections = sectionsOf(body);
    const marked = body
        .replace(HEADING, (...match) => headingOf(match.at(-1), { words, name }))
        .replace(TABLE, labelled)
        .replace(SHOT, (figure) => enlarged(figure, words))
        .replace(PRE, (pre) => `<div class="code" translate="no">${pre}</div>`);
    const html = coloured(unbroken(marked));

    return { html, sections };
}

/** The index of a page: its sections of second level, with those of third under each. */
export function tocOf(sections, words) {
    const entries = sections
        .filter(({ id }) => id !== null)
        .map(
            ({ level, id, heading }) =>
                `<li class="level-${level}"><a href="#${id}">${escapeHtml(heading)}</a></li>`,
        );

    if (entries.length === 0) {
        return '';
    }

    return `<nav class="toc" aria-labelledby="toc-title"><p id="toc-title">${words.onThisPage}</p><ul>${entries.join('')}</ul></nav>`;
}
