import { appNamed } from '../publish/release-tag.mjs';
import { escapeHtml } from './page-source.mjs';

/** The apps of the page, in the order it offers them. */
const APPS = ['request', 'realtime'];

/** The rows of an app, one per kind of installer, each with the system it is for. */
const ROWS = [
    { system: 'windows', kind: 'exe' },
    { system: 'macos', kind: 'dmg' },
    { system: 'linux', kind: 'AppImage' },
    { system: 'linux', kind: 'deb' },
];

/** Where the releases of an app are listed when the page has none of its own to offer. */
const RELEASES = 'https://github.com/usemandor/mandor/releases';

function link(href, text) {
    return `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

function sizeOf(bytes, lang) {
    const megabytes = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(
        bytes / 1_000_000,
    );

    // A size never breaks away from its unit at the end of a line.
    return `${megabytes}\u00a0MB`;
}

/** One installer, by the machine it is for; its whole name and its size are told on it. */
function fileOf(file, { app, words, lang }) {
    const arch = words.arch[`${file.system}-${file.arch}`];
    const size = sizeOf(file.size, lang);
    const said = `${appNamed(app).product}, ${words.systems[file.system]} ${arch}, ${words.kind[file.kind]}, ${size}`;

    return `<a href="${escapeHtml(file.url)}" title="${escapeHtml(`${file.name} · ${size}`)}" aria-label="${escapeHtml(said)}">${escapeHtml(arch)}</a>`;
}

/** The installers of one kind for one system, or nothing when the release has none. */
function rowOf({ system, kind }, files, context) {
    const own = files.filter((file) => file.system === system && file.kind === kind);

    if (own.length === 0) {
        return '';
    }

    return [
        `<li><span class="system">${escapeHtml(context.words.systems[system])}`,
        `<small>${escapeHtml(context.words.kind[kind])}</small></span>`,
        `<span class="files">${own.map((file) => fileOf(file, context)).join('')}</span></li>`,
    ].join('');
}

/** What lets a person check what they downloaded, next to the downloads, as the AGPL asks. */
function checksOf(offer, { words }) {
    const checks = [
        offer.sums === null ? '' : link(offer.sums, words.sums),
        offer.notices === null ? '' : link(offer.notices, words.notices),
        link(offer.source, `${words.source} ${offer.tag}`),
        link(offer.page, words.page),
    ].filter((check) => check !== '');

    return `<p class="checks">${checks.join(' ')}</p>`;
}

/** What an app offers: its installers, or the way to where its releases will be. */
function filesOf(offer, context) {
    if (offer === null) {
        const href = `${RELEASES}?q=${context.app}-v&expanded=true`;

        return `<p>${escapeHtml(context.words.none)} ${link(href, context.words.releases)}</p>`;
    }

    const rows = ROWS.map((row) => rowOf(row, offer.files, context)).join('');

    return `<ul class="systems">${rows}</ul>${checksOf(offer, context)}`;
}

function appOf(app, offer, context) {
    const version =
        offer === null ? '' : `<span class="version">${escapeHtml(offer.version)}</span>`;

    return [
        `<article class="offer" data-app="${app}"><div class="app-name">`,
        `<img src="${context.root}icons/${app}.png" alt="" aria-hidden="true" />`,
        `<h3 translate="no">${escapeHtml(appNamed(app).product)}</h3>${version}</div>`,
        filesOf(offer, { ...context, app }),
        '</article>',
    ].join('');
}

/**
 * The downloads of the page as HTML: a card per app, with a row per system and a link per machine.
 *
 * @param {Record<string, object | null>} downloads the newest release of each app, as
 *   `downloadsOf` gives them
 * @param {{ words: object; lang: string; root: string }} context the words of the page, its
 *   language and the way from it to the root of the site
 */
export function downloadsMarkup(downloads, context) {
    return APPS.map((app) => appOf(app, downloads[app], context)).join('');
}
