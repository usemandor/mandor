/** The Codicons that hold one of the words in a name, a tag or what they are for, one a line. */
export function findCodicons(words, catalogue) {
    const wanted = words.map((word) => word.toLowerCase());
    const lines = catalogue.flatMap(({ names, tags, description }) => {
        const text = [...names, ...tags, description].join(' ').toLowerCase();
        const found = wanted.some((word) => text.includes(word));

        return found ? [`${names.join(', ')}: ${description}`] : [];
    });

    return lines.sort();
}
