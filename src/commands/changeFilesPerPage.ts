// Internal libs
import { changeFilesPerPage, isInteger } from "../utils/Functions";

/**
 * Change files per page command
 */
export default {
  name: "change_files_per_page",
  aliases: ["change_filesperpage", "files_per_page", "filesperpage", "pages"],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the number of files per page");
      return;
    }
    if (!isInteger(args[0])) {
      console.log("The files per page value must be a positive integer");
      return;
    }

    changeFilesPerPage(parseInt(args[0]));
  },
};
