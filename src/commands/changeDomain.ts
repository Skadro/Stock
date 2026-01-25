// Internal libs
import { changeDomain } from "../utils/Functions";

/**
 * Change domain command
 */
export default {
  name: "change_domain",
  aliases: ["domain"],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the domain name");
      return;
    }

    changeDomain(args[0]!);
  },
};
