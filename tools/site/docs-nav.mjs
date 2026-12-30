import { escapeHtml } from './page-source.mjs';

/**
 * The navigation of the documentation from `nav.json`: every page it plans, in reading order,
 * each in the first section that lists it.
 */
export function navOf({ sections, groups }) {
    const listed = sections.flatMap((section) =>
        section.groups.flatMap((id) =>
            groups[id].pages.map((page) => ({ ...page, section, group: groups[id] })),
        ),
    );
    const pages = new Map();

    for (const page of listed.filter(({ slug }) => slug !== undefined)) {
        pages.set(page.slug, pages.get(page.slug) ?? page);
    }

    return { sections, groups, pages };
}

/** An entry that leads to its page, or says the page is still to be written. */
function entryOf(label, slug, at) {
    if (slug === undefined || !at.written.has(slug)) {
        return `<span class="pending"><span>${label}</span> <small>${at.words.soon}</small></span>`;
    }

    const current = slug === at.slug ? ' aria-current="page"' : '';

    return `<a href="${at.href(slug)}"${current}>${label}</a>`;
}

/** The sections of the top bar: each leads to the first of its pages that is written. */
export function sectionsMarkup(nav, at) {
    const here = nav.pages.get(at.slug)?.section ?? nav.sections[0];
    const items = nav.sections.map((section) => {
        const first = section.groups
            .flatMap((id) => nav.groups[id].pages)
            .find(({ slug }) => at.written.has(slug))?.slug;
        const label = escapeHtml(section[at.code]);
        const current = section === here && first !== undefined ? ' aria-current="true"' : '';

        if (first === undefined) {
            return `<li>${entryOf(label, undefined, at)}</li>`;
        }

        return `<li><a href="${at.href(first)}"${current}>${at.glyphs[section.icon]}${label}</a></li>`;
    });

    return `<ul>${items.join('')}</ul>`;
}

/** The groups of the section on screen, each one folding, its pages in order. */
export function sidebarMarkup(nav, at) {
    const section = nav.pages.get(at.slug)?.section ?? nav.sections[0];

    return section.groups
        .map((id) => {
            const group = nav.groups[id];
            const items = group.pages.map(
                (page) => `<li>${entryOf(escapeHtml(page[at.code]), page.slug, at)}</li>`,
            );

            return `<details class="group" open><summary>${escapeHtml(group[at.code])}</summary><ul>${items.join('')}</ul></details>`;
        })
        .join('');
}

/** Where the page sits: documentation, section, group and the page itself. */
export function crumbsMarkup(nav, at) {
    const page = nav.pages.get(at.slug);

    if (page === undefined || at.slug === 'index') {
        return '';
    }

    const trail = [
        entryOf(at.words.home, 'index', at),
        `<span>${escapeHtml(page.section[at.code])}</span>`,
        `<span>${escapeHtml(page.group[at.code])}</span>`,
        `<span aria-current="page">${escapeHtml(page[at.code])}</span>`,
    ];

    return `<nav class="crumbs" aria-label="${at.words.crumbs}"><ol>${trail.map((each) => `<li>${each}</li>`).join('')}</ol></nav>`;
}

function neighbour(nav, at, slug, side) {
    if (slug === undefined) {
        return '';
    }

    const label = escapeHtml(nav.pages.get(slug)[at.code]);

    return `<a class="${side}" href="${at.href(slug)}" rel="${side}"><small>${at.words[side]}</small> <span>${label}</span></a>`;
}

/** The written pages before and after this one, in the order of the navigation. */
export function pagerMarkup(nav, at) {
    const order = [...nav.pages.keys()].filter((slug) => at.written.has(slug));
    const index = order.indexOf(at.slug);

    if (index === -1) {
        return '';
    }

    const links = [
        neighbour(nav, at, order[index - 1], 'prev'),
        neighbour(nav, at, order[index + 1], 'next'),
    ];

    return `<nav class="pager" aria-label="${at.words.pages}">${links.join('')}</nav>`;
}
