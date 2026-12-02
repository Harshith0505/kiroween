# Financial integrity

- Money is integer cents. Never use floats for amounts. Parse strings without floating point.
- Negative means money out, positive means money in.
- Re-importing a file adds nothing. Genuinely identical same-day rows inside one import are all kept (ids are key plus occurrence index).
- Transfers and card repayments are excluded from spend and income.
- Refunds net against the category of the original purchase. Per-category net spend never goes below zero.
- Health is 0-100. Only discretionary pace above budget and per-category overages reduce it. Reaching month end with a fine pace must not cause corruption.
- Essential categories are never roasted and never count toward discretionary pace.
- Categories and essential flags are user-editable.
