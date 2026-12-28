/**
 * `console.table`: the rows of a list or of an object as columns of text, the name of each row in
 * the first one and then a column for each key, or the ones asked for. It stops adding rows once
 * they fill a line of the console. Needs `I`, `display`, `contentsOf`, `write` and `LINE_UNITS`.
 */
export const CONSOLE_TABLE_GUEST = String.raw`
function isRow(value) {
    return typeof value === 'object' && value !== null;
}

// One line of a cell. A break is written as JSON writes it, which is how a secret is still found.
function cellOf(value) {
    if (value === undefined) {
        return '';
    }

    const text = display(value);

    if (I.indexOf(text, '\n') < 0 && I.indexOf(text, '\r') < 0) {
        return text;
    }

    return I.slice(I.stringify(text), 1, -1);
}

function addKeys(columns, seen, row) {
    const keys = I.keys(row);

    for (let index = 0; index < keys.length; index += 1) {
        const key = keys[index];

        if (seen[key] === undefined) {
            seen[key] = true;
            I.push(columns, { title: key, read: (from) => (isRow(from) ? from[key] : undefined) });
        }
    }
}

// The columns asked for, or every key of the rows, and one for the rows that are a plain value.
function columnsOf(data, names, asked) {
    const columns = [];
    const seen = I.create(null);
    let loose = false;

    if (I.isArray(asked)) {
        addKeys(columns, seen, namedBy(asked));

        return columns;
    }

    for (let index = 0; index < names.length; index += 1) {
        const row = data[names[index]];

        if (isRow(row)) {
            addKeys(columns, seen, row);
        } else {
            loose = true;
        }
    }

    if (loose) {
        I.push(columns, { title: 'Values', read: (from) => (isRow(from) ? undefined : from) });
    }

    return columns;
}

// The names asked for as the keys of an object, in their order.
function namedBy(asked) {
    const named = {};

    for (let index = 0; index < asked.length; index += 1) {
        named[I.toText(asked[index])] = true;
    }

    return named;
}

// The cells of each row, the titles first, while they fit in a line of the console.
function gridOf(data, asked) {
    const names = I.keys(data);
    const columns = columnsOf(data, names, asked);
    const titles = ['(index)'];
    let units = 0;

    for (let index = 0; index < columns.length; index += 1) {
        I.push(titles, columns[index].title);
    }

    const grid = [titles];

    for (let index = 0; index < names.length && units < LINE_UNITS; index += 1) {
        const cells = cellsOf(names[index], data[names[index]], columns);

        units += I.join(cells, ' | ').length;
        I.push(grid, cells);
    }

    return grid;
}

function cellsOf(name, row, columns) {
    const cells = [name];

    for (let index = 0; index < columns.length; index += 1) {
        I.push(cells, cellOf(columns[index].read(row)));
    }

    return cells;
}

function widthsOf(grid) {
    const widths = [];

    for (let index = 0; index < grid[0].length; index += 1) {
        widths[index] = widthOf(grid, index);
    }

    return widths;
}

function widthOf(grid, column) {
    let width = 0;

    for (let index = 0; index < grid.length; index += 1) {
        const length = grid[index][column].length;

        width = length > width ? length : width;
    }

    return width;
}

function padded(cells, widths) {
    const out = [];

    for (let index = 0; index < cells.length; index += 1) {
        let text = cells[index];

        while (text.length < widths[index]) {
            text += ' ';
        }

        I.push(out, text);
    }

    return I.trim(I.join(out, ' | '));
}

function tableOf(data, asked) {
    const grid = gridOf(data, asked);
    const widths = widthsOf(grid);
    const lines = [];

    for (let index = 0; index < grid.length; index += 1) {
        I.push(lines, padded(grid[index], widths));
    }

    // Its cells are one line each, so inside a group every line of it moves.
    return I.join(lines, '\n' + indent);
}

function table(data, asked) {
    const held = contentsOf(data);
    const rows = isRow(held) && typeof held.toJSON === 'function' ? held.toJSON() : held;

    // The rows of a list of bytes are its bytes: a hidden one is written as the value it is.
    write('log', [isRow(rows) && !holdsSecretBytes(data) ? tableOf(rows, asked) : data]);
}
`;
