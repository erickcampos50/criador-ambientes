import { push, contacts, overlap } from "../src/domain/geometry.js";
import assert from "node:assert/strict";
let a = [
  { x: 0, y: 0, largura: 5, profundidade: 4, altura: 3 },
  { x: 5, y: 2, largura: 5, profundidade: 4, altura: 3 },
];
assert.equal(contacts(a)[0].area, 6);
a.push({ x: 0, y: 3, largura: 10, profundidade: 2, altura: 3 });
push(a, 2);
for (let r of a)
  for (let s of a)
    if (r !== s) assert(overlap(r, s, "x") <= 0 || overlap(r, s, "y") <= 0);
