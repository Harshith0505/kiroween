# Financial ingestion and audit: requirements

1. WHEN a CSV is imported THE system SHALL auto detect date, description and amount columns and offer manual mapping if detection fails.
2. THE system SHALL store money as integer cents.
3. WHEN the same file is imported again THE system SHALL add no transactions.
4. WHEN identical same-day rows exist in one file THE system SHALL keep all of them.
5. THE system SHALL exclude transfers and card repayments and net refunds against original purchases.
6. THE system SHALL let users edit categories and mark them essential or discretionary, and filter by budget period.
7. THE system SHALL show an audit trail of how each total was calculated.
