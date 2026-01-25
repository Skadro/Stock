import { changeDir } from "../utils/Functions";

/**
 * Change dir command
 */
export default {
  name: "change_dir",
  aliases: ["change_root", "change_rootdir", "dir", "root"],
  execute(args: string[]): void {
    if (args.length === 0) {
      console.log("You must provide the directory name");
      return;
    }

    changeDir(args.join(""));
  },
};
