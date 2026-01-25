// Internal libs
import { changeAdminPassword } from "../utils/Functions";

/**
 * Change admin password command
 */
export default {
  name: "change_admin_password",
  aliases: [
    "change_adminpassword",
    "change_password",
    "password",
    "adminpassword",
    "admin_password",
  ],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the admin password");
      return;
    }

    changeAdminPassword(args.join(""));
  },
};
