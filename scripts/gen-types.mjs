// Regenerates Supabase types from the local DB. Writes the file only on success,
// so a stopped stack can't overwrite good types with an error message.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const out = "src/lib/supabase/database.types.ts";
const types = execSync("npx supabase gen types --lang typescript", {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});

if (!types.includes("export type Database")) {
  console.error("Type generation returned unexpected output; leaving", out, "unchanged.");
  process.exit(1);
}

writeFileSync(out, types);
console.log("Wrote", out);
