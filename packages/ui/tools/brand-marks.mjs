/**
 * The colours of the marks of the outside world, the one closed table the system accepts from
 * outside its tokens. They are theirs: none is lightened or darkened to reach a contrast. A mark
 * that wears one value in each scheme names both here, and the semantic sheets pick one.
 */
export const BRAND_MARKS = {
    'host-gitlab': '#fc6d26',
    'host-bitbucket-light': '#0052cc',
    'host-bitbucket-dark': '#2684ff',
    'host-azure-devops': '#0078d7',
    'transport-graphql': '#e10098',
    'transport-socketio-light': '#010101',
    'transport-socketio-dark': '#ffffff',
    'transport-grpc-light': '#244b5a',
    'transport-grpc-dark': '#00b0ad',
    'transport-mqtt-light': '#660066',
    'transport-mqtt-dark': '#d383d3',
    // STOMP has no colour of its own: the brown of its boot, apart from the orange of SSE.
    'transport-stomp-light': '#7d4e2d',
    'transport-stomp-dark': '#c99e7e',
};
