import * as fs from "node:fs";
import * as path from "node:path";

// Never unlink an unchanged file. A locked replacement must still fail visibly.
export function copyChanged(source: string, destination: string): void {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyChanged(from, to);
      continue;
    }
    if (!entry.isFile()) throw new Error("Unsupported pack entry: " + from);
    try {
      if (fs.existsSync(to) && fs.readFileSync(from).equals(fs.readFileSync(to))) continue;
      fs.copyFileSync(from, to);
      console.log("Updated " + to);
    } catch (error) {
      if (["EBUSY", "EPERM", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) {
        console.error("Close Minecraft Education and any media player, then retry npm run local-deploy: " + to);
      }
      throw error;
    }
  }
}
