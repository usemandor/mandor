/* A button on each block of code that copies it. What a program printed has none. */
const words = document.body.dataset;
const live = document.querySelector('[data-live]');
const BACK_AFTER_MS = 2000;

/* Writes to the clipboard and says it, for a while, where it was asked and to who listens. */
async function copy(text, done, say) {
    let said = done;

    try {
        await navigator.clipboard.writeText(text);
    } catch {
        said = words.copyFailed;
    }

    say(said);
    live.textContent = said;
    setTimeout(() => {
        say(null);
        live.textContent = '';
    }, BACK_AFTER_MS);
}

for (const block of document.querySelectorAll('.code > pre:not(.output)')) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'copy';
    button.textContent = words.copy;
    button.addEventListener('click', () =>
        copy(block.textContent, words.copied, (said) => {
            button.textContent = said ?? words.copy;
        }),
    );
    block.parentElement.append(button);
}

/* The link of a heading goes to its section, as any link, and leaves its address copied. */
for (const anchor of document.querySelectorAll('.anchor')) {
    anchor.addEventListener('click', () =>
        copy(new URL(anchor.getAttribute('href'), location.href).href, words.linkCopied, (said) => {
            if (said === null) {
                delete anchor.dataset.copied;
            } else {
                anchor.dataset.copied = said;
            }
        }),
    );
}
