/** A workspace of Realtime with every kind of thing a document carries, a file at a time. */
export const REALTIME_SAMPLE: Record<string, string> = {
    'connections/agents.yaml': `id: agents
name: Agents chat
transport: socketio
url: '{{chatUrl}}'
description: Chat between the agents of one tenant.
headers: []
params:
    - { key: tenant, value: '{{tenant}}', enabled: true }
environmentId: null
socketio: { namespace: /agents, auth: { token: '{{token}}' } }
`,
    'connections/feed.yaml': `id: feed
name: Ticket feed
transport: websocket
url: '{{wsScheme}}://{{wsHost}}/tickets'
description: Live changes of the tickets. Needs a token.
headers: []
environmentId: null
auth: { type: bearer, token: '{{token}}' }
`,
    'environments/local.yaml': `id: local
name: Local
variables:
    - { name: wsScheme, value: 'ws', enabled: true, secret: false }
    - { name: wsHost, value: 'localhost:3000', enabled: true, secret: false }
    - { name: chatUrl, value: 'http://localhost:4000', enabled: true, secret: false }
    - { name: tenant, value: 'acme', enabled: true, secret: false }
    - { name: token, value: '', enabled: true, secret: true }
    - { name: retries, value: '3', enabled: true, secret: false }
`,
    'environments/prod.yaml': `id: prod
name: Production
variables:
    - { name: wsScheme, value: 'wss', enabled: true, secret: false }
    - { name: wsHost, value: 'ws.mesa.test', enabled: true, secret: false }
    - { name: chatUrl, value: 'https://chat.mesa.test', enabled: true, secret: false }
    - { name: tenant, value: 'acme', enabled: true, secret: false }
    - { name: token, value: '', enabled: true, secret: true }
    - { name: retries, value: '3', enabled: true, secret: false }
`,
    'collections/agentes/collection.yaml': `name: Agents
description: The chat of the agents.
`,
    'collections/agentes/say.yaml': `kind: socketio
name: Say something
tags: []
channel: /agents
event: message
direction: outgoing
payloadType: json
payload: '{"text": "On it", "retries": {{retries}}}'
`,
    'collections/tickets/collection.yaml': `name: Tickets
description: What the ticket feed says and hears.
`,
    'collections/tickets/changed.yaml': `kind: message
name: Ticket changed
tags: []
channel: ticket.changed
direction: incoming
payloadType: json
payload: '{"ticket": "tk_1", "status": "open"}'
`,
    'collections/tickets/subscribe.yaml': `kind: message
name: Subscribe to a ticket
tags: []
channel: ticket.subscribe
direction: outgoing
payloadType: json
payload: '{"ticket": "tk_1"}'
schema: '{"type": "object", "required": ["ticket"], "properties": {"ticket": {"type": "string"}}}'
`,
    'docs/getting-started.md': `---
title: Getting started
---

Open the ticket feed with a token, then subscribe to a ticket.
`,
};
