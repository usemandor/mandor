/**
 * The `console` the script has. Beside its four levels it has the rest of the names a script of
 * a browser or of Postman may call: none of them ends a script, whatever it is handed. A level
 * the output has not (`debug`, `dir`, `table`) writes as `log`. Needs `I`, `show`,
 * `write`, `shift` and `table`.
 */
export const CONSOLE_METHODS_GUEST = String.raw`
const COUNTS = I.create(null);
const TIMERS = I.create(null);

// The arguments behind a first one, with no iterator a script could replace.
function led(first, args) {
    const all = [first];

    for (let index = 0; index < args.length; index += 1) {
        I.push(all, args[index]);
    }

    return all;
}

function labelOf(label) {
    return label === undefined ? 'default' : show(label);
}

function consoleAssert(condition, ...args) {
    if (condition) {
        return;
    }

    write('error', led(args.length === 0 ? 'Assertion failed' : 'Assertion failed:', args));
}

function countUp(label) {
    const key = labelOf(label);

    COUNTS[key] = (COUNTS[key] || 0) + 1;
    write('log', [key + ': ' + COUNTS[key]]);
}

function countReset(label) {
    COUNTS[labelOf(label)] = 0;
}

function time(label) {
    TIMERS[labelOf(label)] = I.now();
}

// Writes what a timer has run; whether there is one is what it answers.
function timeLog(label, ...args) {
    const key = labelOf(label);

    if (TIMERS[key] === undefined) {
        write('warn', ['No timer named ' + key]);

        return false;
    }

    write('log', led(key + ': ' + (I.now() - TIMERS[key]) + ' ms', args));

    return true;
}

function timeEnd(label) {
    if (timeLog(label)) {
        delete TIMERS[labelOf(label)];
    }
}

function group(...label) {
    if (label.length > 0) {
        write('log', label);
    }

    shift(1);
}

function groupEnd() {
    shift(-1);
}

// What a method could not write is said instead of ending the script.
function quiet(method) {
    return (...args) => {
        try {
            I.apply(method, undefined, args);
        } catch {
            write('log', ['[unprintable]']);
        }
    };
}

const consoleApi = {
    log(...args) { write('log', args); },
    info(...args) { write('info', args); },
    warn(...args) { write('warn', args); },
    error(...args) { write('error', args); },
    debug(...args) { write('log', args); },
    dirxml(...args) { write('log', args); },
    dir(value) { write('log', [value]); },
    trace(...args) { write('log', led('Trace:', args)); },
    assert: quiet(consoleAssert),
    table: quiet(table),
    group: quiet(group),
    groupCollapsed: quiet(group),
    groupEnd: quiet(groupEnd),
    count: quiet(countUp),
    countReset: quiet(countReset),
    time: quiet(time),
    timeLog: quiet(timeLog),
    timeEnd: quiet(timeEnd),
    clear() {},
};
`;
