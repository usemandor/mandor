/*
 * Closes the notice of the unsigned apps until the session of the browser ends. It runs before the
 * page is painted, so a closed notice never shows for an instant on the next page.
 */
(function () {
    const KEY = 'mandor-unsigned-closed';
    const root = document.documentElement;

    function wasClosed() {
        try {
            return sessionStorage.getItem(KEY) !== null;
        } catch {
            return false;
        }
    }

    function keepClosed() {
        try {
            sessionStorage.setItem(KEY, '');
        } catch {
            // A browser that keeps nothing still closes it on this page.
        }
    }

    function close() {
        root.dataset.unsigned = 'closed';
        keepClosed();
        document.querySelector('#main').focus({ preventScroll: true });
    }

    function wire() {
        const button = document.querySelector('.unsigned button');

        button.hidden = false;
        button.addEventListener('click', close);
    }

    if (wasClosed()) {
        root.dataset.unsigned = 'closed';
    }

    document.addEventListener('DOMContentLoaded', wire);
})();
