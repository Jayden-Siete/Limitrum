import { createHash } from "node:crypto";

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, sortValue(entry)]),
  );
}

export function stableJson(value: unknown) {
  return JSON.stringify(sortValue(value));
}

export function sha256Json(value: unknown) {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}
