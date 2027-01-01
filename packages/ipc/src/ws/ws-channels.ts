/** The channels of the sockets a window holds open, which only Realtime serves. */
export const WS_CHANNELS = {
    wsActivityConfigure: 'ws:activity-configure',
    wsOpen: 'ws:open',
    wsSend: 'ws:send',
    wsClose: 'ws:close',
    wsRetryNow: 'ws:retry-now',
    wsCheckLines: 'ws:check-lines',
    wsOperationStart: 'ws:operation-start',
    wsOperationStop: 'ws:operation-stop',
    wsSubscribe: 'ws:subscribe',
    wsUnsubscribe: 'ws:unsubscribe',
    wsAcknowledge: 'ws:acknowledge',
    wsGraphqlSchemaRead: 'ws:graphql-schema-read',
    wsGraphqlIntrospect: 'ws:graphql-introspect',
    wsState: 'ws:state',
    wsActivity: 'ws:activity',
    wsScriptNote: 'ws:script-note',
} as const;
