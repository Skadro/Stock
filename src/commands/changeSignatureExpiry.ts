// Internal libs
import { changeSignatureExpiry, isInteger } from "../utils/Functions";

/**
 * Change signature expiry command
 */
export default {
  name: "change_signature_expiry",
  aliases: [
    "change_sig_expiry",
    "change_sigexpiry",
    "sigexpiry",
    "sig_expiry",
    "signature",
    "expiry",
  ],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the expiry time (in seconds)");
      return;
    }
    if (!isInteger(args[0])) {
      console.log("The expiry time must be a positive integer");
      return;
    }

    changeSignatureExpiry(parseInt(args[0]));
  },
};
