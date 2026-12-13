const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;
const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);

export function serializeId(value: number | string): number | string {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new RangeError("ID cannot be represented safely as a number");
  }

  const exactId = BigInt(value);
  if (exactId <= 0n || exactId > MAX_POSTGRES_BIGINT) {
    throw new RangeError("ID is outside the PostgreSQL BIGINT range");
  }

  return exactId <= MAX_SAFE_INTEGER ? Number(exactId) : exactId.toString();
}

export function parsePositiveBigintId(value: unknown): string | undefined {
  let text: string;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value <= 0) {
      return undefined;
    }
    text = String(value);
  } else if (typeof value === "string" && /^\d+$/.test(value)) {
    text = value;
  } else {
    return undefined;
  }

  const exactId = BigInt(text);
  if (exactId <= 0n || exactId > MAX_POSTGRES_BIGINT) {
    return undefined;
  }

  return exactId.toString();
}