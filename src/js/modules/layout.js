import Alert from "./alert.js";
import QueryParams from "../lib/queryparams.js";

// The stable fallback defaults to Dagre. Match the nightly in the editor and exports.
export const PLAYGROUND_LAYOUT = "tala";

// Retire URL overrides without changing the source.
export function migrateLayoutLink() {
  const requested = QueryParams.get("layout")?.toLowerCase();
  if (requested === undefined) return;
  QueryParams.del("layout");
  if (requested === "dagre" || requested === "elk") {
    const label = requested === "dagre" ? "Dagre" : "ELK";
    Alert.show(
      "This link selected " + label + ". The Playground now uses TALA.",
      8000,
      "success"
    );
  }
}
