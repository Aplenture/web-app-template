/** Sample logic. It gives the checks something to work with until a project replaces it. */
export class Counter {
  #value: number;

  constructor(start = 0) {
    this.#value = start;
  }

  get value(): number {
    return this.#value;
  }

  add(): number {
    this.#value += 1;
    return this.#value;
  }
}
