import { describe, expect, it } from 'vitest';

import { downloadsMarkup } from '../../site/downloads-markup.mjs';

const WORDS = {
    systems: { windows: 'Windows', macos: 'macOS', linux: 'Linux & more' },
    arch: {
        'windows-x64': 'x64',
        'windows-arm64': 'Arm64',
        'macos-arm64': 'Apple silicon',
        'macos-x64': 'Intel',
        'linux-x64': 'x64',
        'linux-arm64': 'Arm64',
    },
    kind: { exe: 'Installer', dmg: 'Disk image', AppImage: 'AppImage', deb: 'Debian package' },
    sums: 'Checksums',
    notices: 'Third-party notices',
    source: 'Source',
    page: 'Release notes',
    none: 'Nothing released yet.',
    releases: 'Releases',
};

const CONTEXT = { words: WORDS, lang: 'en', root: '../' };

function offer(tag, version, files) {
    return {
        version,
        tag,
        page: `https://github.com/usemandor/mandor/releases/tag/${tag}`,
        source: `https://github.com/usemandor/mandor/tree/${tag}`,
        sums: `https://example.test/${tag}/SHA256SUMS`,
        notices: null,
        files,
    };
}

const WINDOWS = {
    system: 'windows',
    arch: 'x64',
    kind: 'exe',
    name: 'Mandor-Request-0.1.0-win-x64.exe',
    size: 98_765_432,
    url: 'https://example.test/request-v0.1.0/Mandor-Request-0.1.0-win-x64.exe',
};

const LINUX = {
    ...WINDOWS,
    system: 'linux',
    kind: 'deb',
    name: 'Mandor-Request-0.1.0-linux-amd64.deb',
};

/** The card of an app, from its opening tag to its end. */
function cardOf(html, app) {
    return new RegExp(`<article class="offer" data-app="${app}">(.*?)</article>`, 'u').exec(
        html,
    )?.[1];
}

describe('the downloads of the page', () => {
    it('give each app a card with its icon, its name and its version', () => {
        const request = offer('request-v0.2.0-beta.1', '0.2.0-beta.1', [WINDOWS]);
        const html = downloadsMarkup({ request, realtime: null }, CONTEXT);

        expect(cardOf(html, 'request')).toContain('src="../icons/request.png"');
        expect(cardOf(html, 'request')).toContain('<h3 translate="no">Mandor Request</h3>');
        expect(cardOf(html, 'request')).toContain('<span class="version">0.2.0-beta.1</span>');
        expect(cardOf(html, 'realtime')).toContain('<h3 translate="no">Mandor Realtime</h3>');
        expect(cardOf(html, 'realtime')).not.toContain('class="version"');
    });

    it('put on one row the installers of a kind, one link per machine', () => {
        const arm = { ...WINDOWS, arch: 'arm64', url: 'https://example.test/arm64.exe' };
        const request = offer('request-v0.1.0', '0.1.0', [WINDOWS, arm, LINUX]);
        const card = cardOf(downloadsMarkup({ request, realtime: null }, CONTEXT), 'request');
        const rows = card.match(/<li>.*?<\/li>/gu);

        expect(rows).toHaveLength(2);
        expect(rows[0]).toContain('Windows<small>Installer</small>');
        expect(rows[0]).toContain(`<a href="${WINDOWS.url}"`);
        expect(rows[0]).toContain('<a href="https://example.test/arm64.exe"');
        expect(rows[1]).toContain('Linux &amp; more<small>Debian package</small>');
    });

    it('name each link in full for who does not see its row, with its size', () => {
        const request = offer('request-v0.1.0', '0.1.0', [WINDOWS]);
        const html = downloadsMarkup({ request, realtime: null }, CONTEXT);

        expect(html).toContain(
            'aria-label="Mandor Request, Windows x64, Installer, 98.8\u00a0MB">x64</a>',
        );
        expect(html).toContain('title="Mandor-Request-0.1.0-win-x64.exe · 98.8\u00a0MB"');
    });

    it('write the size the way the language of the page writes numbers', () => {
        const request = offer('request-v0.1.0', '0.1.0', [WINDOWS]);
        const html = downloadsMarkup({ request, realtime: null }, { ...CONTEXT, lang: 'es' });

        expect(html).toContain('98,8\u00a0MB');
    });

    it('lead an app with nothing released to where its releases will be', () => {
        const html = downloadsMarkup({ request: null, realtime: null }, CONTEXT);

        expect(cardOf(html, 'realtime')).toContain(
            '<p>Nothing released yet. <a href="https://github.com/usemandor/mandor/releases?q=realtime-v&amp;expanded=true">Releases</a></p>',
        );
    });

    it('put the checksums, the source of the tag and the release next to the installers', () => {
        const request = offer('request-v0.1.0', '0.1.0', [WINDOWS]);
        const html = downloadsMarkup({ request, realtime: null }, CONTEXT);

        expect(html).toContain(
            '<a href="https://example.test/request-v0.1.0/SHA256SUMS">Checksums</a>',
        );
        expect(html).toContain(
            '<a href="https://github.com/usemandor/mandor/tree/request-v0.1.0">Source request-v0.1.0</a>',
        );
        expect(html).not.toContain('Third-party notices');
    });
});
