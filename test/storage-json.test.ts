import { expect, test } from "bun:test";
import { jsonToValue, valueToJson } from "../src/sim/sim.ts";
import { MDict, type Value } from "../src/vm/values.ts";

const dict = (...pairs: [Value, Value][]) => {
  const d = new MDict();
  for (const [k, v] of pairs) d.put(k, v);
  return d;
};

test("a dictionary keyed by ordinary strings is stored as a plain JSON object, nested ones too", () => {
  const json = valueToJson(dict(["say", "hello"], ["key", dict(["paired", true], ["id", "ab12"])], ["list", [1, dict(["a", 2])]]));
  expect(json).toEqual({ say: "hello", key: { paired: true, id: "ab12" }, list: [1, { a: 2 }] });
  expect(valueToJson(jsonToValue(json))).toEqual(json);
});

test("number-like string keys keep the ordered form, because a JSON object would list them first", () => {
  const d = dict(["b", 1], ["10", 2], ["a", 3]);
  const json = valueToJson(d) as { $dict: [string, number][] };
  expect(json.$dict).toEqual(d.entries() as [string, number][]);
  expect((jsonToValue(json) as MDict).entries()).toEqual(d.entries());
});

test("keys that aren't strings, or that start with $ like the boxed forms, keep the ordered form", () => {
  expect(valueToJson(dict([1, "one"], ["two", 2]))).toEqual({ $dict: [[1, "one"], ["two", 2]] });
  expect(valueToJson(dict(["$f", 1.5]))).toEqual({ $dict: [["$f", 1.5]] });
  expect((jsonToValue({ $dict: [["$f", 2]] }) as MDict).entries()).toEqual([["$f", 2]]);
});

test("a ByteArray comes back as bytes", () => {
  const back = jsonToValue(JSON.parse(JSON.stringify(valueToJson([new Uint8Array([0, 200, 255])]))));
  expect(back).toEqual([new Uint8Array([0, 200, 255])]);
});
