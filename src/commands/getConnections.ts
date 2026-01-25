// Internal libs
import { server } from "../utils/Storage";

/**
 * Get connections command
 */
export default {
  name: "get_connections",
  aliases: ["getconnections", "connections"],
  execute(): void {
    if (server.server !== undefined)
      server.server.getConnections((err: Error | null, count: number) => {
        if (err !== null) {
          console.log(err);
          return;
        }

        console.log(`Current connections: ${count}`);
      });
  },
};
