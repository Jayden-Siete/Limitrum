import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(root, "apps", "web", "out", "index.html");

for (const file of [destination, "research/index.html", "lab.html", "limitrum-lab.html", "downloads/limitrum-self-hosted.zip", "downloads/release.json", "downloads/SHA256SUMS"]) {
  await access(path.resolve(path.dirname(destination), file));
}

console.log("Firebase Hosting root is ready:", path.relative(root, destination));
