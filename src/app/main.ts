import { Counter } from "./counter.ts";

const counter = new Counter();
const count = document.querySelector("#count");

document.querySelector("#add")?.addEventListener("click", () => {
  if (count) count.textContent = String(counter.add());
});
