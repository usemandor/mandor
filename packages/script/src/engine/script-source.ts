import type { MandorMember, StandardName } from '../api/api-entry.js';
import { API_BY_EVENT, STANDARD_NAMES } from '../api/script-api.js';
import { CUT_MARK } from '../contract/clamp-text.js';
import type { ScriptRunInput } from '../contract/script-run.js';
import { SCRIPT_LIMITS } from '../limits/script-limits.js';

import { CONSOLE_GUEST } from './guest/console-guest.js';
import { CONSOLE_METHODS_GUEST } from './guest/console-methods-guest.js';
import { CONSOLE_TABLE_GUEST } from './guest/console-table-guest.js';
import { DEEP_EQUAL_GUEST } from './guest/deep-equal-guest.js';
import { EFFECTS_GUEST } from './guest/effects-guest.js';
import { ENCODING_GUEST } from './guest/encoding-guest.js';
import { EXPECT_GUEST } from './guest/expect-guest.js';
import { EXPECT_INCLUDE_GUEST } from './guest/expect-include-guest.js';
import { EXPECT_KEYS_GUEST } from './guest/expect-keys-guest.js';
import { EXPECT_PROPERTY_GUEST } from './guest/expect-property-guest.js';
import { EXPECT_NUMBER_GUEST } from './guest/expect-number-guest.js';
import { EXPECT_THROW_GUEST } from './guest/expect-throw-guest.js';
import { EXPECT_VALUE_GUEST } from './guest/expect-value-guest.js';
import { FRAME_GUEST } from './guest/frame-guest.js';
import { INSPECT_GUEST } from './guest/inspect-guest.js';
import { INSPECT_LEAF_GUEST } from './guest/inspect-leaf-guest.js';
import { INSPECT_LIST_GUEST } from './guest/inspect-list-guest.js';
import { INTRINSICS_GUEST } from './guest/intrinsics-guest.js';
import { LINES_GUEST } from './guest/lines-guest.js';
import { LISTS_GUEST } from './guest/lists-guest.js';
import { PROMISE_GUEST } from './guest/promise-guest.js';
import { REQUEST_GUEST } from './guest/request-guest.js';
import { RESPONSE_ASSERTION_GUEST } from './guest/response-assertion-guest.js';
import { RESPONSE_BODY_GUEST } from './guest/response-body-guest.js';
import { RESPONSE_GUEST } from './guest/response-guest.js';
import { SEND_GUEST } from './guest/send-guest.js';
import { SEND_PAYLOAD_GUEST } from './guest/send-payload-guest.js';
import { SOCKET_GUEST } from './guest/socket-guest.js';
import { TEST_GUEST } from './guest/test-guest.js';
import { VARIABLES_GUEST } from './guest/variables-guest.js';
import { HOST_DYNAMIC } from './dynamic-bridge.js';
import { loadedGuestOf } from './optional-loader.js';
import type { OptionalGuest } from './optional-guest.js';
import { HOST_SCHEMA } from './schema-bridge.js';
import { HOST_SEND } from './send-bridge.js';
import { PENDING_MESSAGE } from './session.js';
import { WATCH_NAME, watchAsync } from './watch-async.js';

/** The name of the one global the guest keeps for the host: it cannot be replaced or deleted. */
export const RESCUE = 'mandorRescue';

/** The line of the source where the script starts. */
export const SCRIPT_FIRST_LINE = 4;

// What each name of JavaScript every script has is in the guest; the rest come with the
// optional guest, and are undefined when the script names none of them. The script gets them all
// as parameters of its function.
const STANDARD_GUEST: Partial<Record<StandardName, string>> = {
    console: 'consoleApi',
    atob: 'atob',
    btoa: 'btoa',
    URLSearchParams: 'URLSearchParams',
};

// What each member of `mandor` is in the guest.
const MEMBER_GUEST: Record<MandorMember, string> = {
    variables: 'variablesApi',
    test: 'test',
    expect: 'expect',
    request: 'requestApi',
    response: 'responseApi',
    message: 'messageApi',
    socket: 'socketApi',
    sendRequest: 'sendRequest',
    crypto: 'cryptoApi',
};

/** The parameters of the function of the script: the names of JavaScript, then `mandor`. */
const PARAMETERS = [...STANDARD_NAMES, 'mandor'].join(', ');

/** The guest line that builds `mandor` with what the event shows, and no other member. */
function mandorOf(members: readonly MandorMember[], optional: OptionalGuest): string {
    const fields = members
        .filter((member) => member !== 'crypto' || optional.signs)
        .map((member) => `${member}: ${MEMBER_GUEST[member]}`)
        .join(', ');

    return `const mandorApi = { ${fields} };`;
}

/** The guest line that lines up what the parameters of the script get. */
function argsOf(optional: OptionalGuest): string {
    const given = { ...STANDARD_GUEST, ...optional.names };
    const args = STANDARD_NAMES.map((name) => given[name] ?? 'undefined').join(', ');

    return `const ARGS = [${args}, mandorApi];`;
}

function guestOf(input: ScriptRunInput): string {
    const { members, requestWrites } = API_BY_EVENT[input.event];
    const optional = loadedGuestOf(input.source);

    return [
        INTRINSICS_GUEST,
        `const SNAPSHOT = I.parse(${JSON.stringify(JSON.stringify(input.snapshot))});`,
        `const LINE_UNITS = ${String(SCRIPT_LIMITS.lineBytes)};`,
        `const CUT_MARK = ${JSON.stringify(CUT_MARK)};`,
        `const SOCKET_SENDS = ${String(SCRIPT_LIMITS.socketSendsPerRun)};`,
        `const WRITES = ${JSON.stringify(requestWrites)};`,
        `const RESCUE = ${JSON.stringify(RESCUE)};`,
        `const SEND_NAME = ${JSON.stringify(HOST_SEND)};`,
        `const SCHEMA_NAME = ${JSON.stringify(HOST_SCHEMA)};`,
        `const DYNAMIC_NAME = ${JSON.stringify(HOST_DYNAMIC)};`,
        `const PENDING_MESSAGE = ${JSON.stringify(PENDING_MESSAGE)};`,
        `const WATCH_NAME = ${JSON.stringify(WATCH_NAME)};`,
        'const OUT = { effects: [], logs: [], tests: [], unhandled: [] };',
        CONSOLE_GUEST,
        CONSOLE_TABLE_GUEST,
        CONSOLE_METHODS_GUEST,
        PROMISE_GUEST,
        LISTS_GUEST,
        EFFECTS_GUEST,
        VARIABLES_GUEST,
        ENCODING_GUEST,
        LINES_GUEST,
        REQUEST_GUEST,
        RESPONSE_GUEST,
        SEND_PAYLOAD_GUEST,
        SEND_GUEST,
        SOCKET_GUEST,
        TEST_GUEST,
        DEEP_EQUAL_GUEST,
        INSPECT_LIST_GUEST,
        INSPECT_LEAF_GUEST,
        INSPECT_GUEST,
        EXPECT_GUEST,
        EXPECT_VALUE_GUEST,
        EXPECT_PROPERTY_GUEST,
        EXPECT_INCLUDE_GUEST,
        EXPECT_KEYS_GUEST,
        EXPECT_NUMBER_GUEST,
        EXPECT_THROW_GUEST,
        RESPONSE_ASSERTION_GUEST,
        RESPONSE_BODY_GUEST,
        ...optional.guests,
        mandorOf(members, optional),
        argsOf(optional),
        FRAME_GUEST,
    ].join('\n');
}

/**
 * The source the engine runs. The script goes first, in a block of its own inside an async
 * function whose parameters are the names of JavaScript and `mandor`, and the guest after it as
 * the argument: the guest is built before the function runs, and nothing of it is in the scope of
 * the script. The block lets the script declare any name, `mandor` too: it shadows.
 */
export function scriptSourceOf(input: ScriptRunInput): string {
    return `(function (run) {\nreturn run(async function (${PARAMETERS}) {\n{\n${watchAsync(input.source)}\n}\n});\n})((function () {\n${guestOf(input)}\n})())`;
}
