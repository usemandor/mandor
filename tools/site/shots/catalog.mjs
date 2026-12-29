import { heroCard } from './scenes/hero-card.mjs';
import { heroDocs } from './scenes/hero-docs.mjs';
import { heroRealtime } from './scenes/hero-realtime.mjs';
import { heroRequest } from './scenes/hero-request.mjs';
import { appsAuth } from './scenes/apps-auth.mjs';
import { appsConflict } from './scenes/apps-conflict.mjs';
import { appsDoc } from './scenes/apps-doc.mjs';
import { appsExport } from './scenes/apps-export.mjs';
import { appsImport } from './scenes/apps-import.mjs';
import { appsOrigins } from './scenes/apps-origins.mjs';
import { appsSearch } from './scenes/apps-search.mjs';
import { appsTree } from './scenes/apps-tree.mjs';
import { appsVariable } from './scenes/apps-variable.mjs';
import { appsWorkspaces } from './scenes/apps-workspaces.mjs';
import { requestAuth } from './scenes/request-auth.mjs';
import { requestCode } from './scenes/request-code.mjs';
import { requestCompare } from './scenes/request-compare.mjs';
import { requestCookies } from './scenes/request-cookies.mjs';
import { requestEnvironment } from './scenes/request-environment.mjs';
import { requestExample } from './scenes/request-example.mjs';
import { requestGraphql } from './scenes/request-graphql.mjs';
import { requestParams } from './scenes/request-params.mjs';
import { requestResponse } from './scenes/request-response.mjs';
import { requestTests } from './scenes/request-tests.mjs';
import { startRealtime } from './scenes/start-realtime.mjs';
import { realtimeWindow } from './scenes/realtime-window.mjs';
import { realtimeSocketio } from './scenes/realtime-socketio.mjs';
import { realtimeDetail } from './scenes/realtime-detail.mjs';
import { realtimeSettings } from './scenes/realtime-settings.mjs';
import { realtimeGraphql } from './scenes/realtime-graphql.mjs';
import { realtimeSchema } from './scenes/realtime-schema.mjs';
import { realtimeMessage } from './scenes/realtime-message.mjs';

/** Every picture of the site and the documentation, each drawn by its own scene. */
export const SCENES = [
    heroRequest,
    heroRealtime,
    heroCard,
    heroDocs,
    appsAuth,
    appsConflict,
    appsDoc,
    appsExport,
    appsImport,
    appsOrigins,
    appsSearch,
    appsTree,
    appsVariable,
    appsWorkspaces,
    requestAuth,
    requestCode,
    requestCompare,
    requestCookies,
    requestEnvironment,
    requestExample,
    requestGraphql,
    requestParams,
    requestResponse,
    requestTests,
    startRealtime,
    realtimeWindow,
    realtimeSocketio,
    realtimeDetail,
    realtimeSettings,
    realtimeGraphql,
    realtimeSchema,
    realtimeMessage,
];
