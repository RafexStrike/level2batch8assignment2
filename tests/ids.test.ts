import assert from "node:assert/strict";
import test from "node:test";
import { parsePositiveBigintId, serializeId } from "../src/utils/ids.js";

test("serializes safe PostgreSQL IDs as JSON-number-compatible values", () => {
  assert.equal(serializeId("42"), 42);
  assert.equal(serializeId("9007199254740991"), Number.MAX_SAFE_INTEGER);
});

test("preserves PostgreSQL BIGINT IDs beyond JavaScript's safe integer range", () => {
  const id = "9007199254740992";
  assert.equal(serializeId(id), id);
  assert.equal(parsePositiveBigintId(id), id);
});

test("accepts the largest PostgreSQL BIGINT without numeric conversion", () => {
  const id = "9223372036854775807";
  assert.equal(serializeId(id), id);
  assert.equal(parsePositiveBigintId(id), id);
});

test("rejects IDs outside PostgreSQL BIGINT and unsafe numeric inputs", () => {
  assert.equal(parsePositiveBigintId("9223372036854775808"), undefined);
  assert.equal(parsePositiveBigintId(Number.MAX_SAFE_INTEGER + 1), undefined);
  assert.throws(() => serializeId(Number.MAX_SAFE_INTEGER + 1), RangeError);
});