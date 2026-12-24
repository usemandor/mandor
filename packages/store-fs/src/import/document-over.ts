/**
 * A list the document writes over one a person has worked on: where both name a thing the
 * document's lines take its place, what only the person names stays, and what is new goes after.
 */
export function documentOver<Line>(
    current: readonly Line[],
    incoming: readonly Line[],
    nameOf: (line: Line) => string,
): Line[] {
    const arriving = Map.groupBy(incoming, nameOf);
    const held = new Set(current.map(nameOf));
    const placed = new Set<string>();
    const kept = current.flatMap((line) => {
        const name = nameOf(line);
        const theirs = arriving.get(name);

        if (theirs === undefined) {
            return [line];
        }

        if (placed.has(name)) {
            return [];
        }

        placed.add(name);

        return theirs;
    });

    return [...kept, ...incoming.filter((line) => !held.has(nameOf(line)))];
}

type Secretive = { name: string; secret?: boolean | undefined };

/**
 * The same for variables, where one that is secret on either side stays as the person has it:
 * its value is kept by the system and no document takes it away.
 */
export function documentOverVariables<Variable extends Secretive>(
    current: readonly Variable[],
    incoming: readonly Variable[],
): Variable[] {
    const held = new Set(current.map((variable) => variable.name));
    const secret = new Set(
        [...current, ...incoming]
            .filter((variable) => variable.secret === true)
            .map((variable) => variable.name),
    );
    const writable = incoming.filter(
        (variable) => !held.has(variable.name) || !secret.has(variable.name),
    );

    return documentOver(current, writable, (variable) => variable.name);
}
