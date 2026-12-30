/**
 * A policy is written on the line itself or in the comment right above it, with a reason after
 * the colon. The comment may run over several lines; a line of code ends it.
 *
 * @param {readonly string[]} lines
 * @param {number} index from zero
 * @param {string} policy
 */
export function excused(lines, index, policy) {
    const said = new RegExp(`// ${policy}: \\S`, 'u');

    if (said.test(lines[index] ?? '')) {
        return true;
    }

    for (let above = index - 1; above >= 0 && /^\s*\/\//u.test(lines[above] ?? ''); above -= 1) {
        if (said.test(lines[above] ?? '')) {
            return true;
        }
    }

    return false;
}
