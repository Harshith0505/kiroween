/** Money is always integer cents. Negative = money out, positive = money in. */
export type Cents = number;

export interface Transaction {
  id: string;
  /** ISO date YYYY-MM-DD */
  date: string;
  /** Optional local time HH:MM (24h) */
  time?: string;
  description: string;
  amountCents: Cents;
  /** Category id, see CategoryDef */
  category: string;
  /**
   * Only set on hypothetical copies made by the Parallel Universe. The amount before the what-if
   * change, so a refund still finds the purchase it belongs to after that purchase is reduced.
   */
  originalAmountCents?: Cents;
  /** Optional free-text place, e.g. "Lisbon, Portugal". Never coordinates; at most 120 characters. */
  location?: string;
}

export interface CategoryDef {
  id: string;
  name: string;
  /** Essential spend is never roasted and never counts toward discretionary pace. */
  essential: boolean;
  /** Lowercase substrings matched against the description. */
  keywords: string[];
}

export interface CategoryConfig {
  categories: CategoryDef[];
  /** Normalized merchant -> category id, wins over keywords. */
  merchantOverrides: Record<string, string>;
}

export interface BudgetPeriod {
  /** Inclusive ISO dates */
  start: string;
  end: string;
}

export interface Budget {
  /** Monthly budget for discretionary spend, in cents. */
  monthlyCents: Cents;
  perCategory?: Record<string, Cents>;
}

export interface RecurringCharge {
  merchant: string;
  amountCents: Cents;
  count: number;
  cadence: 'weekly' | 'monthly';
}

export interface FinanceSummary {
  netSpendCents: Cents;
  essentialCents: Cents;
  discretionaryCents: Cents;
  incomeCents: Cents;
  refundCents: Cents;
  byCategory: Record<string, Cents>;
  excludedCount: number;
}

export interface HealthReport {
  /** 0-100, 100 is healthy */
  health: number;
  /** 0-100, 100 - health */
  corruption: number;
  pace: number;
  overBudgetCategories: string[];
}
