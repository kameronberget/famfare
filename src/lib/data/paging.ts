import "server-only";

const PAGE = 1000;

// The API returns at most 1000 rows per request; read every page. Give the
// query a stable order so pages don't overlap.
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data } = await page(from, from + PAGE - 1);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}
