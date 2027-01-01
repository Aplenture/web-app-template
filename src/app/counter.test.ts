import { expect, test } from "vitest";
import { Counter } from "./counter.ts";

test("counts up from zero", () => {
  const counter = new Counter();

  expect(counter.add()).toBe(1);
  expect(counter.add()).toBe(2);
});

test("continues from a stored value", () => {
  const counter = new Counter(5);

  expect(counter.add()).toBe(6);
  expect(counter.value).toBe(6);
});
