/*
 * The theme a person picks for the site, kept in their own browser. It runs before the page is
 * painted, so the page never shows one theme and then the other. Without it, or with nothing
 * picked, the page follows the system.
 */
(function () {
    const KEY = 'mandor-theme';
    const root = document.documentElement;

    function kept() {
        try {
            return localStorage.getItem(KEY);
        } catch {
            return null;
        }
    }

    function keep(theme) {
        try {
            if (theme === 'system') {
                localStorage.removeItem(KEY);
            } else {
                localStorage.setItem(KEY, theme);
            }
        } catch {
            // A browser that keeps nothing still shows the theme on this page.
        }
    }

    function show(theme) {
        if (theme === 'light' || theme === 'dark') {
            root.dataset.theme = theme;
        } else {
            delete root.dataset.theme;
        }
    }

    function wire() {
        for (const button of document.querySelectorAll('[data-theme-menu]')) {
            button.hidden = false;
        }

        for (const choice of document.querySelectorAll('input[name="theme"]')) {
            choice.checked = choice.value === (root.dataset.theme ?? 'system');
            choice.addEventListener('change', () => {
                show(choice.value);
                keep(choice.value);
            });
        }
    }

    show(kept());
    document.addEventListener('DOMContentLoaded', wire);
})();
