// Internal libs
import { config } from "../utils/Storage";

/**
 * Reload config command
 */
export default {
  name: "reload_config",
  aliases: ["reload_cfg", "reload", "config", "cfg"],
  execute(): void {
    config.reload();
    console.log("Config file reloaded");
  },
};
