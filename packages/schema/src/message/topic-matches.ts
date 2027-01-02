/** A filter shared among a group: the group is the broker's business, not the topic's. */
const SHARED = /^\$share\/[^/]*\//u;

/**
 * Whether a topic is one a filter asks for, the way MQTT reads it: `+` takes one level, a last
 * `#` takes its parent and everything under it, and neither takes a topic that opens with `$`
 * from the first level.
 */
export function topicMatches(filter: string, topic: string): boolean {
    const wanted = filter.replace(SHARED, '').split('/');
    const levels = topic.split('/');

    if (topic.startsWith('$') && (wanted[0] === '#' || wanted[0] === '+')) {
        return false;
    }

    const rest = wanted.at(-1) === '#';
    const fixed = rest ? wanted.slice(0, -1) : wanted;
    const long = rest ? levels.length >= fixed.length : levels.length === fixed.length;

    return long && fixed.every((level, at) => level === '+' || level === levels[at]);
}
