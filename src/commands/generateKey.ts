// Internal libs
import { generateKey } from "../utils/Functions";

/**
 * Generate key command
 */
export default {
  name: "generate_key",
  aliases: ["regenerate_key", "key"],
  execute(): void {
    generateKey();
  },
};
