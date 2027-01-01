import type { Migration } from "../core/storage.ts";

/** Everything the app stores permanently. */
export interface StoredData {
  count: number;
}

/**
 * When the format of the stored data changes, add a migration at the end. Never change or remove
 * one that is already in a release. Before that, give it a new name whenever you change it.
 *
 * {
 *   name: "rename count to clicks",
 *   change(data) {
 *     data.set("clicks", data.get("count"));
 *     data.delete("count");
 *   },
 * }
 */
export const migrations: Migration[] = [];
