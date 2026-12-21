import { publicCatalogue } from './public-catalogue';

it('requires positive available stock and price before counting and paging the sales catalogue', async () => {
  const previous = process.env.WEB_SELLABLE_ONLY;
  try {
    process.env.WEB_SELLABLE_ONLY = 'true';
    const query = jest.fn().mockResolvedValue([{ total: 0n, rows: [] }]);
    await publicCatalogue(
      { $transaction: (fn: any) => fn({ $queryRaw: query }) },
      { inStock: false },
      new Date(),
    );
    const sql = query.mock.calls[0][0].sql;
    expect(sql).toContain('e.available > 0 AND e.price > 0');
    expect(sql.indexOf('e.available > 0')).toBeLessThan(sql.indexOf('LIMIT'));
  } finally {
    if (previous === undefined) delete process.env.WEB_SELLABLE_ONLY;
    else process.env.WEB_SELLABLE_ONLY = previous;
  }
});
