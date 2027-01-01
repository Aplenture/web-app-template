import { expect, test } from "vitest";
import { Counter } from "./counter.ts";

test("counts up from zero", () => {
  const counter = new Counter();

  expect(counter.add()).toBe(1);
  expect(counter.add()).toBe(2);
});
