// Internal libs
import { changeSignupAllowed } from "../utils/Functions";

/**
 * Change signup allowed command
 */
export default {
  name: "change_signup_allowed",
  aliases: [
    "change_signupallowed",
    "signup_allowed",
    "signupallowed",
    "signup",
  ],
  execute(args: string[]): void {
    if (
      args.length === 0 ||
      !["true", "false"].includes(args[0]?.toLowerCase() ?? "")
    ) {
      console.log('You must provide either "true" or "false"');
      return;
    }

    changeSignupAllowed(args[0]?.toLowerCase() === "true");
  },
};
