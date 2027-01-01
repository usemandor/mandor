import type { RequestLine } from '../request/request-line.js';
import type { MessageFields } from './message-fields.js';

/** What only MQTT 5 carries beside the payload; kept and not sent on a 3.1.1 connection. */
export type MqttMessageProperties = {
    contentType?: string | undefined;
    responseTopic?: string | undefined;
    correlationData?: string | undefined;
    messageExpirySeconds?: number | undefined;
    userProperties?: RequestLine[] | undefined;
};

/** One reusable message of the collection, for an MQTT connection. */
export type MqttMessageItem = MessageFields & {
    /** Where it is published. It takes a template, and it is absent until somebody names it. */
    topic?: string | undefined;
    /** How hard the broker tries to deliver it; absent is 0. */
    qos?: 0 | 1 | 2 | undefined;
    /** Whether the broker keeps it for those who subscribe later. */
    retain?: boolean | undefined;
    properties?: MqttMessageProperties | undefined;
};
