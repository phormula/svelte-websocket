import { Server } from "node:http";
import type { Server as HttpServer } from "node:http";
import type { Plugin, ViteDevServer } from "vite";
import { startWebSocketServer, type WebSocketServer } from "./websocket.js";

export const DEFAULT_WEBSOCKET_MODULE_PATH = "src/lib/server/websocket/index.ts";
export const DEFAULT_WEBSOCKET_EXPORT_NAME = "webSocketServer";

export interface SvelteKitWebSocketPluginOptions {
  exportName?: string;
  exitOnError?: boolean;
  id?: string;
  modulePath?: string;
}

function isWebSocketServer(value: unknown): value is WebSocketServer {
  return typeof value === "function";
}

function formatStartupError(error: unknown): string {
  if (error instanceof Error) {
    return error.stack ?? error.message;
  }

  return String(error);
}

async function bootWebSocketModule(
  devServer: ViteDevServer,
  httpServer: HttpServer,
  options: Required<Omit<SvelteKitWebSocketPluginOptions, "id">> &
    Pick<SvelteKitWebSocketPluginOptions, "id">
): Promise<void> {
  const module = (await devServer.ssrLoadModule(options.modulePath)) as Record<string, unknown>;
  const webSocketServer = module[options.exportName];

  if (!isWebSocketServer(webSocketServer)) {
    throw new Error(
      `Expected "${options.exportName}" from "${options.modulePath}" to be a function.`
    );
  }

  await startWebSocketServer(httpServer, webSocketServer, {
    id: options.id ?? `${options.modulePath}:${options.exportName}`
  });
}

export function svelteKitWebSocketPlugin(
  options: SvelteKitWebSocketPluginOptions = {}
): Plugin {
  const resolvedOptions = {
    exportName: DEFAULT_WEBSOCKET_EXPORT_NAME,
    exitOnError: true,
    modulePath: DEFAULT_WEBSOCKET_MODULE_PATH,
    ...options
  };

  return {
    name: "sveltekit-websocket-server",
    configureServer(devServer) {
      if (!devServer.httpServer || !(devServer.httpServer instanceof Server)) {
        return;
      }

      const httpServer = devServer.httpServer as HttpServer;
      const start = async () => {
        try {
          await bootWebSocketModule(devServer, httpServer, resolvedOptions);
        } catch (error) {
          devServer.config.logger.error(
            `[svelte-websocket] Failed to start websocket server.\n${formatStartupError(error)}`
          );

          if (resolvedOptions.exitOnError) {
            process.exit(1);
          }
        }
      };

      if (httpServer.listening) {
        void start();
        return;
      }

      httpServer.once("listening", () => {
        void start();
      });
    }
  };
}
