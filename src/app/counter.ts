/** Sample logic. It gives the checks something to work with until a project replaces it. */
export class Counter {
  #value = 0;

  add(): number {
    this.#value += 1;
    return this.#value;
  }
}
