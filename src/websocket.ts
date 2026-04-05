import type { Server as HttpServer } from "node:http";

export const DEFAULT_WEBSOCKET_GLOBAL_KEY = "startRealtimeServer";

const startedServersSymbol = Symbol.for("svelte-websocket.started-servers");

type StartableHttpServer = HttpServer & {
  [startedServersSymbol]?: Set<string>;
};

export type WebSocketServer = (server: HttpServer) => void | Promise<void>;

export interface ExposeWebSocketServerOptions {
  globalKey?: string;
}

export interface StartWebSocketServerOptions {
  id?: string;
}

function getStartId(webSocketServer: WebSocketServer, id?: string): string {
  const fallbackId = webSocketServer.name || "default";

  return id ?? fallbackId;
}

export function exposeWebSocketServer(
  webSocketServer: WebSocketServer,
  options: ExposeWebSocketServerOptions = {}
): WebSocketServer {
  const globalKey = options.globalKey ?? DEFAULT_WEBSOCKET_GLOBAL_KEY;
  const scopedGlobal = globalThis as typeof globalThis & Record<string, unknown>;

  scopedGlobal[globalKey] = webSocketServer;
  return webSocketServer;
}

export function getExposedWebSocketServer(
  options: ExposeWebSocketServerOptions = {}
): WebSocketServer | undefined {
  const globalKey = options.globalKey ?? DEFAULT_WEBSOCKET_GLOBAL_KEY;
  const scopedGlobal = globalThis as typeof globalThis & Record<string, unknown>;
  const candidate = scopedGlobal[globalKey];

  return typeof candidate === "function" ? (candidate as WebSocketServer) : undefined;
}

export async function startWebSocketServer(
  httpServer: HttpServer,
  webSocketServer: WebSocketServer,
  options: StartWebSocketServerOptions = {}
): Promise<boolean> {
  const startableServer = httpServer as StartableHttpServer;
  const startedServers = startableServer[startedServersSymbol] ?? new Set<string>();
  const startId = getStartId(webSocketServer, options.id);

  startableServer[startedServersSymbol] = startedServers;

  if (startedServers.has(startId)) {
    return false;
  }

  startedServers.add(startId);

  try {
    await webSocketServer(httpServer);
    return true;
  } catch (error) {
    startedServers.delete(startId);
    throw error;
  }
}
