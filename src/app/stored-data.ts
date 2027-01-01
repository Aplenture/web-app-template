import type { Migration } from "../core/storage.ts";

/** Everything the app stores permanently. */
export interface StoredData {
  count: number;
}

/**
 * When the stored data changes, add a function that converts the old data. Never change or remove
 * one that is already in a release. An example that renames a value:
 *
 * (data) => {
 *   data.set("clicks", data.get("count"));
 *   data.delete("count");
 * }
 */
export const migrations: Migration[] = [];
