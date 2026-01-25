// Internal libs
import { changeSocketTimeout, isInteger } from "../utils/Functions";

/**
 * Change socket timeout command
 */
export default {
  name: "change_socket_timeout",
  aliases: [
    "change_sockettimeout",
    "sockettimeout",
    "socket_timeout",
    "socket",
  ],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log(
        "You must provide the socket timeout value (in milliseconds)",
      );
      return;
    }
    if (!isInteger(args[0])) {
      console.log("The socket timeout value must be a positive integer");
      return;
    }

    changeSocketTimeout(parseInt(args[0]));
  },
};
