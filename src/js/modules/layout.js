import Alert from "./alert.js";
import QueryParams from "../lib/queryparams.js";

// TALA is the only engine. Retire URL overrides without changing the source.
export function migrateLayoutLink() {
  const requested = QueryParams.get("layout")?.toLowerCase();
  if (requested === undefined) return;
  QueryParams.del("layout");
  if (requested === "dagre" || requested === "elk") {
    const label = requested === "dagre" ? "Dagre" : "ELK";
    Alert.show(
      "This link selected " + label + ", which has been retired. D2 now uses TALA.",
      8000,
      "success"
    );
  }
}
