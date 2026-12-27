/*
 * The search of the documentation: it reads the index the build wrote for the language on screen,
 * the first time it is opened, and looks in it here. Nothing typed leaves the browser.
 */
const dialog = document.querySelector('dialog.search');
const opener = document.querySelector('[data-search-open]');
const input = dialog.querySelector('input');
const list = dialog.querySelector('[role="listbox"]');
const status = dialog.querySelector('[role="status"]');
const MOST_RESULTS = 12;
const SNIPPET = 140;
/*
 * Where a word is found says how much it counts: a heading over a title, a title over text. The
 * top of a page has its title for heading too: a page named as searched comes before a section.
 */
const WEIGHTS = [
    ['heading', 8],
    ['page', 4],
    ['text', 1],
];
let index = null;
let active = 0;

/* A word is found however it is written: with or without capitals and accents. */
function fold(text) {
    return text
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();
}

async function load() {
    const answer = await fetch(dialog.dataset.index);

    if (!answer.ok) {
        throw new Error(String(answer.status));
    }

    const entries = await answer.json();

    return entries.map((entry) => ({
        ...entry,
        found: { heading: fold(entry.s ?? entry.p), page: fold(entry.p), text: fold(entry.x) },
    }));
}

function scoreOf({ found }, word) {
    return WEIGHTS.reduce(
        (score, [field, weight]) => score + (found[field].includes(word) ? weight : 0),
        0,
    );
}

/* Every word has to be somewhere in an entry: each one more narrows what is found. */
function matching(entries, words) {
    return entries
        .map((entry) => ({ entry, scores: words.map((word) => scoreOf(entry, word)) }))
        .filter(({ scores }) => scores.every((score) => score > 0))
        .map(({ entry, scores }) => ({
            entry,
            score: scores.reduce((sum, score) => sum + score, 0),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, MOST_RESULTS)
        .map(({ entry }) => entry);
}

/* What was searched is found in the folded text: each of its letters says where it came from. */
function foldedAt(text) {
    const at = [];
    let folded = '';

    for (let index = 0; index < text.length; index += 1) {
        const letters = fold(text[index]);

        folded += letters;
        at.push(...Array.from(letters, () => index));
    }

    return { folded, at };
}

/* Where each word sits in a text, in order, those that touch or overlap told as one. */
function rangesOf(text, words) {
    const { folded, at } = foldedAt(text);
    const found = [];

    for (const word of words) {
        let from = folded.indexOf(word);

        while (from !== -1) {
            found.push([at[from], at[from + word.length - 1] + 1]);
            from = folded.indexOf(word, from + word.length);
        }
    }

    return found.sort(([first], [second]) => first - second);
}

function joined(ranges) {
    const all = [];

    for (const [from, to] of ranges) {
        const last = all.at(-1);

        if (last !== undefined && from <= last[1]) {
            last[1] = Math.max(last[1], to);
        } else {
            all.push([from, to]);
        }
    }

    return all;
}

/* A word as short as «de» sits inside many others: it is marked only when nothing longer was typed. */
function telling(words) {
    const long = words.filter((word) => word.length > 2);

    return long.length > 0 ? long : words;
}

/* The start of the text is cut a little before the first word found in it. */
function snippetOf({ x }, words) {
    const [first] = rangesOf(x, words);
    const from = Math.max(0, (first?.[0] ?? 0) - 40);
    const cut = x.slice(from, from + SNIPPET);

    return `${from > 0 ? '…' : ''}${cut}${from + SNIPPET < x.length ? '…' : ''}`;
}

function span(name, text, words) {
    const element = document.createElement('span');
    let done = 0;

    element.className = name;

    for (const [from, to] of joined(rangesOf(text, words))) {
        const mark = document.createElement('mark');

        mark.textContent = text.slice(from, to);
        element.append(text.slice(done, from), mark);
        done = to;
    }

    element.append(text.slice(done));

    return element;
}

function optionOf(entry, position, words) {
    const option = document.createElement('a');

    option.id = `search-result-${String(position)}`;
    option.href = `${dialog.dataset.base}${entry.u}`;
    option.tabIndex = -1;
    option.setAttribute('role', 'option');
    option.append(
        span('where', entry.s === null ? entry.p : `${entry.p} › ${entry.s}`, words),
        span('snippet', snippetOf(entry, words), words),
    );

    return option;
}

function choose(position) {
    const options = [...list.children];

    if (options.length === 0) {
        input.removeAttribute('aria-activedescendant');

        return;
    }

    active = (position + options.length) % options.length;
    options.forEach((option, at) => option.setAttribute('aria-selected', String(at === active)));
    input.setAttribute('aria-activedescendant', options[active].id);
    options[active].scrollIntoView?.({ block: 'nearest' });
}

function show(found, words) {
    list.replaceChildren(...found.map((entry, at) => optionOf(entry, at, words)));
    input.setAttribute('aria-expanded', String(found.length > 0));
    choose(0);
}

function counted(total) {
    return total === 0 ? dialog.dataset.empty : dialog.dataset.count.replace('{n}', String(total));
}

async function look() {
    const words = fold(input.value).split(/\s+/u).filter(Boolean);

    if (words.length === 0) {
        show([], []);
        status.textContent = '';

        return;
    }

    try {
        index ??= load();

        const found = matching(await index, words);

        show(found, telling(words));
        status.textContent = counted(found.length);
    } catch {
        index = null;
        status.textContent = dialog.dataset.failed;
    }
}

function open() {
    if (!dialog.open) {
        dialog.showModal();
    }

    input.select();
    input.focus();
}

function close() {
    dialog.close();
}

const KEYS = {
    ArrowDown: () => choose(active + 1),
    ArrowUp: () => choose(active - 1),
    Enter: () => list.children[active]?.click(),
    Escape: close,
};

function typing(target) {
    return target.closest('input, textarea, select, [contenteditable]') !== null;
}

function asksToOpen(event) {
    if (event.ctrlKey || event.metaKey) {
        return event.key.toLowerCase() === 'k';
    }

    return event.key === '/' && !typing(event.target);
}

document.addEventListener('keydown', (event) => {
    if (asksToOpen(event)) {
        event.preventDefault();
        open();
    }
});
/* The arrows and Enter are of the field: the button beside it keeps its own keys. */
dialog.addEventListener('keydown', (event) => {
    const ofTheDialog = event.key === 'Escape' || event.target === input;

    if (ofTheDialog && Object.hasOwn(KEYS, event.key)) {
        event.preventDefault();
        KEYS[event.key]();
    }
});
dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('a, [data-search-close]') !== null) {
        close();
    }
});
input.addEventListener('input', look);
opener.addEventListener('click', open);
opener.hidden = false;
