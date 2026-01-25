// External libs
import express from "express";

// Internal libs
import { server } from "../utils/Storage";
import { stopServer, serverSetup } from "../utils/Functions";

/**
 * Restart server command
 */
export default {
  name: "restart_server",
  aliases: ["restart", "start"],
  execute(): void {
    if (server.app !== undefined || server.server !== undefined) stopServer();
    server.app = express();
    serverSetup();
  },
};
