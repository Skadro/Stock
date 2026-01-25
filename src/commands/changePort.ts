// Internal libs
import { changePort, isInteger } from "../utils/Functions";

/**
 * Change port command
 */
export default {
  name: "change_port",
  aliases: ["port"],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the port");
      return;
    }
    if (!isInteger(args[0])) {
      console.log("The port must be a positive integer");
      return;
    }

    changePort(parseInt(args[0]));
  },
};
