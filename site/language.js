/*
 * Opens the site in the language of the browser. Only somebody who arrives from outside at an
 * address without a language is taken to theirs: a link to a language is that language, whoever
 * walks the site stays in the one they read, and the one picked in the menu is kept in their own
 * browser and wins over any other. With none of the languages of the site, it stays in English.
 */
(function () {
    const KEY = 'mandor-language';

    function kept() {
        try {
            return localStorage.getItem(KEY);
        } catch {
            return null;
        }
    }

    function keep(code) {
        try {
            localStorage.setItem(KEY, code);
        } catch {
            // A browser that keeps nothing is asked again on the next visit.
        }
    }

    /** Whether the page before this one was of the site: the web and its documentation are one. */
    function isWalking() {
        if (document.referrer === '') {
            return false;
        }

        const from = new URL(document.referrer).hostname;
        const web = location.hostname.replace(/^docs\./, '');

        return from === web || from === `docs.${web}`;
    }

    /** The address of this page in each language it is written in, by its code. */
    function translations() {
        const links = document.querySelectorAll('link[rel="alternate"][hreflang]');

        return new Map(
            Array.from(links, (link) => [link.hreflang, new URL(link.href).pathname]).filter(
                ([code]) => code !== 'x-default',
            ),
        );
    }

    /** The first language somebody reads that the page is in: `pt-PT` reads the one in `pt`. */
    function wanted(written) {
        const read = [kept(), ...navigator.languages].filter((tag) => tag !== null);

        return read.map((tag) => tag.toLowerCase().split('-')[0]).find((code) => written.has(code));
    }

    function open() {
        const written = translations();
        const [first] = written.keys();
        const code = wanted(written);

        if (document.documentElement.lang === first && code !== undefined && code !== first) {
            location.replace(`${written.get(code)}${location.search}${location.hash}`);
        }
    }

    function wire() {
        for (const link of document.querySelectorAll('#languages a[hreflang]')) {
            link.addEventListener('click', () => {
                keep(link.hreflang);
            });
        }
    }

    if (!isWalking()) {
        open();
    }

    document.addEventListener('DOMContentLoaded', wire);
})();
