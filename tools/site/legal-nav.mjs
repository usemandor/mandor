import { escapeHtml } from './page-source.mjs';

/** The pages of text, in the order a person reads them: the one the foot lists them in too. */
export const LEGAL_PAGES = ['privacy', 'terms', 'licenses', 'trademarks', 'security', 'signing'];

/** The menu beside a page of text: all of them, by the name the foot gives each, with this one marked. */
export function legalNavOf(slug, words) {
    const links = LEGAL_PAGES.map((page) => {
        const current = page === slug ? ' aria-current="page"' : '';

        return `<li><a href="${page}.html"${current}>${escapeHtml(words[page])}</a></li>`;
    });

    return `<nav class="doc-pages" aria-labelledby="doc-pages"><p id="doc-pages">${escapeHtml(words.legalNav)}</p><ul>${links.join('')}</ul></nav>`;
}
