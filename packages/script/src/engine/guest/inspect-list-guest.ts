/**
 * A list of items in the forty characters of `inspect`, with `…(n)` for what does not fit, as
 * the `loupe` of chai 4 cuts it.
 */
export const INSPECT_LIST_GUEST = String.raw`
const INSPECT_LIMIT = 40;
const CUT = '\u2026';

// What a signature made out of a secret, in lower case: a text that holds one is never cut,
// since a piece of it would go past what hides it.
const SHOWN_WHOLE = [];

function shownWhole(string) {
    const low = I.toLower(string);
    let held = false;

    for (let index = 0; index < SHOWN_WHOLE.length; index += 1) {
        held = held || I.indexOf(low, SHOWN_WHOLE[index]) >= 0;
    }

    return held;
}

function trimmed(text, length) {
    const string = I.toText(text);

    if (shownWhole(string)) {
        return string;
    }

    if (CUT.length > length && string.length > CUT.length) {
        return CUT;
    }

    if (string.length > length && string.length > CUT.length) {
        return I.slice(string, 0, length - CUT.length) + CUT;
    }

    return string;
}

// The items of a list, as many as fit, and then how many are left.
function listText(list, options, itemText) {
    const listing = { list, options, itemText, room: options.truncate, output: '', peek: '', left: '' };

    for (let index = 0; index < list.length; index += 1) {
        if (!takeItem(listing, index)) {
            break;
        }
    }

    return listing.output + listing.left;
}

function takeItem(listing, index) {
    const size = listing.list.length;
    const last = index + 1 === size;

    listing.left = CUT + '(' + (size - index) + ')';
    listing.options.truncate = listing.room - listing.output.length - (last ? 0 : 2);

    const text = listing.peek || listing.itemText(listing.list[index], listing.options) + (last ? '' : ', ');
    const spot = { index, last, nearlyLast: index + 2 === size, text };

    if (overflows(listing, spot)) {
        return false;
    }

    return last ? keepEntry(listing, spot) : lookAhead(listing, spot);
}

// Whether this item no longer fits, and the listing ends before it.
function overflows(listing, spot) {
    const next = listing.output.length + spot.text.length;

    if (spot.last) {
        return next > listing.room && listing.output.length + listing.left.length <= listing.room;
    }

    return !spot.nearlyLast && next + listing.left.length > listing.room;
}

function keepEntry(listing, spot) {
    listing.output += spot.text;
    listing.peek = '';
    listing.left = '';

    return true;
}

function lookAhead(listing, spot) {
    const next = listing.output.length + spot.text.length;
    const after = listing.itemText(listing.list[spot.index + 1], listing.options) + (spot.nearlyLast ? '' : ', ');

    listing.peek = after;

    if (spot.nearlyLast && next + listing.left.length > listing.room && next + after.length > listing.room) {
        return false;
    }

    listing.output += spot.text;

    if (!spot.nearlyLast && next + after.length >= listing.room) {
        listing.left = CUT + '(' + (listing.list.length - spot.index - 1) + ')';

        return false;
    }

    listing.left = '';

    return true;
}
`;
