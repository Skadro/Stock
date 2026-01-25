// Internal libs
import { stopServer } from "../utils/Functions";

/**
 * Shutdown command
 */
export default {
  name: "shutdown",
  aliases: ["stop"],
  execute(): void {
    stopServer();
    process.exit(0);
  },
};
