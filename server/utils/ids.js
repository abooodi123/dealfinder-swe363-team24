/**
 * Document ids.
 *
 * DealFinder keeps the same string ids the front end already uses
 * (store ids are readable slugs such as "urban-nest"; other records use short
 * random ids such as "rev_k3j9x2m1q8"), so pages and links keep working.
 */
import { randomBytes } from "node:crypto";

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Random id with a readable prefix, e.g. newId("rev") -> "rev_k3j9x2m1q8p4". */
export function newId(prefix) {
  const bytes = randomBytes(12);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
}

/** "Palm & Pine Décor!" -> "palm-pine-decor" */
export function slugify(text) {
  return String(text)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "store";
}

/**
 * A store id that is not taken yet: "urban-nest", then "urban-nest-2", ...
 * @param {string} name
 * @param {(id: string) => Promise<boolean>} exists
 */
export async function uniqueSlug(name, exists) {
  const base = slugify(name);
  let candidate = base;
  for (let n = 2; await exists(candidate); n++) candidate = `${base}-${n}`;
  return candidate;
}
