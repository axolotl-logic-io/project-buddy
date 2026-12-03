// Project Buddy’s copy uses English. Keep thousands grouping consistent
// across visible counts and their accessible names.
const COUNT = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

function formatCount(count: number): string {
  return COUNT.format(count);
}

export { formatCount };
