/** One pair of a query as the url writes it: its text, and the name and value it says. */
type PairAsWritten = { text: string; key: string; value: string; bare?: true };

/** A url as it was written: what stands before its query, each pair of it, and its `#` part. */
export type AddressAsWritten = { base: string; pairs: PairAsWritten[]; hash: string };

/** A pair split at its first `=`: one written with none says so, as its row does. */
export function writtenPairOf(text: string): PairAsWritten {
    const cut = text.indexOf('=');

    return cut < 0
        ? { text, key: text, value: '', bare: true }
        : { text, key: text.slice(0, cut), value: text.slice(cut + 1) };
}

export function writtenAddressOf(url: string): AddressAsWritten {
    const hash = /#.*$/su.exec(url)?.[0] ?? '';
    const written = url.slice(0, url.length - hash.length);
    const cut = written.indexOf('?');
    const [base, query] = cut < 0 ? [written, ''] : [written.slice(0, cut), written.slice(cut + 1)];
    const pairs = query
        .split('&')
        .filter((text) => text !== '')
        .map(writtenPairOf);

    return { base, pairs, hash };
}
