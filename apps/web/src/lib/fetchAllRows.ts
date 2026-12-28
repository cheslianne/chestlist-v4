/** Supabase returns at most this many rows per request. */
const PAGE_SIZE = 1000;

interface PageResult {
  data: any[] | null;
  error: any;
}

/**
 * Reads every row of a query, one page after another. A plain select silently stops at 1,000 rows,
 * which would drop older transactions from the account balances. The query needs a stable order.
 */
export async function fetchAllRows(
  page: (from: number, to: number) => PromiseLike<PageResult>
): Promise<PageResult> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}
