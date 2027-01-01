import type { MqttClient as Library } from 'mqtt';

import type { MqttLine } from './mqtt-line.js';

/** One attempt's pieces once it has dialed: the library, and the line it speaks over. */
export type MqttSession = {
    client: Library;
    line: MqttLine;
    /** Whether the connection speaks MQTT 5. */
    version5: boolean;
};
