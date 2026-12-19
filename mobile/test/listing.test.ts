import { describe, expect, it } from "vitest";
import { filterSort } from "../src/core/listing";

// made-up songs, newest first
const L = [
  { id: "c", title: "Saffron Rain", artist_name: "Meera Kaul", duration_ms: 281000 },
  { id: "a", title: "Night Ferry", artist_name: "Lumen Coast", duration_ms: 244000 },
  { id: "b", title: "Amber Streetlights", artist_name: "Lumen Coast", duration_ms: 244000 },
  { id: "d", title: "Barish Ké Baad", artist_name: "Tara Bhosale", duration_ms: 274000 },
];
const ids = (x: { id: string }[]) => x.map((s) => s.id).join("");

describe("library search and sort", () => {
  it("matches every word, any order, any case, title or artist", () => {
    expect(ids(filterSort(L, "coast NIGHT", "newest"))).toBe("a");
    expect(ids(filterSort(L, "lumen", "newest"))).toBe("ab");
    expect(ids(filterSort(L, "ke baad", "newest"))).toBe("d");   // accents fold
    expect(filterSort(L, "nothing like this", "newest")).toEqual([]);
  });
  it("sorts with a stable tie-break", () => {
    expect(ids(filterSort(L, "", "newest"))).toBe("cabd");
    expect(ids(filterSort(L, "", "oldest"))).toBe("dbac");
    expect(ids(filterSort(L, "", "az"))).toBe("bdac");
    expect(ids(filterSort(L, "", "za"))).toBe("cadb");
    expect(ids(filterSort(L, "", "longest"))).toBe("cdab");   // a and b tie: by id
  });
  it("search and sort combine", () => {
    expect(ids(filterSort(L, "lumen", "az"))).toBe("ba");
    expect(ids(filterSort(L, "  ", "oldest"))).toBe("dbac");
  });
});

import { sortResults } from "../src/core/listing";
describe("search result sorts", () => {
  const R = [
    { id: "x", title: "Thagyan", duration_ms: 317000, views: 35e6, rank: 0 },
    { id: "y", title: "Afreen Afreen", duration_ms: 500000, views: 801e6, rank: 1 },
    { id: "z", title: "Remix", duration_ms: 291000, views: 0, rank: 2 },
    { id: "w", title: "Blockbuster", duration_ms: 275000, views: 35e6, rank: 3 },
  ];
  it("orders by views, best match, name and length, and drops nothing", () => {
    expect(ids(sortResults(R, "views"))).toBe("yxwz");   // x and w tie: YouTube's order
    expect(ids(sortResults(R, "best"))).toBe("xyzw");
    expect(ids(sortResults(R, "az"))).toBe("ywzx");
    expect(ids(sortResults(R, "za"))).toBe("xzwy");
    expect(ids(sortResults(R, "longest"))).toBe("yxzw");
  });
});
