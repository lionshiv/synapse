// Prisma Decimal values cannot be sent directly in JSON. This converts nested
// Prisma results into plain browser-safe values while retaining exact money text.
export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, item) =>
    typeof item === "object" && item?.constructor?.name === "Decimal" ? item.toString() : item,
  ));
}
