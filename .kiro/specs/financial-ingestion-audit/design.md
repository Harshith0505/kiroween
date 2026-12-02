# Financial ingestion and audit: design

Modules in src/finance: parse, csv, categorize, dedupe, analysis. Audit view lists included, excluded and netted rows with reasons.

All logic is pure and unit tested. See steering/tech-architecture.md.

## Release integrity policies (CSV and refunds)

- Amounts: `parseAmountToCents` rejects anything that is not a number with optional sign, parentheses, one currency symbol or code, CR/DR suffix and grouping. Letters inside a number (for example `1O0.00`) are rejected, never stripped.
- Skipped rows: `importCsv` returns `skipped` (row number and reason) and `warnings`. The import UI lists them. Skipped rows never reach the ledger.
- Direction: "Bank shows spending as positive" only flips a single signed Amount column. With Debit/Credit columns, Debit is always money out (`12.50` -> -1250) and Credit always money in (`50.00` -> +5000). A row with both filled, or neither, is skipped.
- Refund matching: a refund matches the latest earlier purchase at the same merchant. Same-day: if both have times, the purchase must be at or before the refund (equal times match, ties break by id). If either time is missing, same-day matching is allowed. A refund with no eligible purchase is unmatched and reduces `other`.
- Cross-period: a refund only nets against spend in its own period.
- Parallel Universe: savings are the drop in net discretionary spend (spend minus refunds) in the period, so a fully refunded purchase saves $0. Overlapping sliders combine as (1 - f1)(1 - f2), cents are summed first, and weekly/monthly/annual projections are rounded once. Hypothetical copies carry `originalAmountCents` so refund attribution is unchanged. The real ledger is never mutated.
