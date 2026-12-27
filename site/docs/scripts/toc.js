/* Marks, in the index of the page, the section the reader is in. */
const links = [...document.querySelectorAll('.toc a')];
const headings = links.map((link) => document.getElementById(link.hash.slice(1)));
/* A heading is the one on screen once it passes under the header of the site. */
const LINE = 140;

function atTheEnd() {
    const { scrollHeight } = document.documentElement;

    return window.scrollY > 0 && window.innerHeight + window.scrollY >= scrollHeight - 2;
}

function current() {
    if (atTheEnd()) {
        return links.length - 1;
    }

    return headings.reduce(
        (found, heading, at) => (heading.getBoundingClientRect().top <= LINE ? at : found),
        0,
    );
}

function mark() {
    const at = current();

    links.forEach((link, position) => {
        if (position === at) {
            link.setAttribute('aria-current', 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

if (links.length > 0) {
    window.addEventListener('scroll', mark, { passive: true });
    mark();
}
