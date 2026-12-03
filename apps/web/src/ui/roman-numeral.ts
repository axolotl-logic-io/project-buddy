// A count as a lower-case roman numeral, as a rubricator keys a note: 1 is
// i, 4 is iv, 12 is xii.

// Each decimal digit's numeral, by place: ones, tens and hundreds.
const DECIMAL_BASE = 10;
const THOUSANDS = 1000;
const PLACES: readonly (readonly string[])[] = [
  ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"],
  ["", "x", "xx", "xxx", "xl", "l", "lx", "lxx", "lxxx", "xc"],
  ["", "c", "cc", "ccc", "cd", "d", "dc", "dcc", "dccc", "cm"],
];

function romanNumeral(count: number): string {
  const whole = Math.trunc(count);
  const thousands = Math.trunc(whole / THOUSANDS);
  const rest = PLACES.map((numerals, place) => {
    const digit = Math.trunc(whole / DECIMAL_BASE ** place) % DECIMAL_BASE;
    return numerals[digit] ?? "";
  })
    .reverse()
    .join("");
  return "m".repeat(thousands) + rest;
}

export { romanNumeral };
