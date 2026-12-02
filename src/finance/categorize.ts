import type { CategoryConfig, CategoryDef } from './types';

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'rent', name: 'Rent', essential: true, keywords: ['rent', 'landlord', 'mortgage'] },
  { id: 'groceries', name: 'Groceries', essential: true, keywords: ['grocer', 'supermarket', 'market basket', 'greenleaf'] },
  { id: 'utilities', name: 'Utilities', essential: true, keywords: ['electric', 'water bill', 'gas bill', 'internet', 'utility'] },
  { id: 'transport', name: 'Transport', essential: true, keywords: ['metro', 'transit', 'fuel', 'bus pass', 'train'] },
  { id: 'health', name: 'Health', essential: true, keywords: ['pharmacy', 'clinic', 'dentist', 'doctor'] },
  { id: 'coffee', name: 'Coffee', essential: false, keywords: ['coffee', 'cafe', 'espresso', 'latte'] },
  { id: 'delivery', name: 'Food delivery', essential: false, keywords: ['delivery', 'doordash', 'takeaway', 'snackdash', 'grubway'] },
  { id: 'dining', name: 'Dining out', essential: false, keywords: ['restaurant', 'diner', 'bistro', 'pizzeria', 'tavern'] },
  { id: 'subscriptions', name: 'Subscriptions', essential: false, keywords: ['subscription', 'streamly', 'musicbox', 'cloudlocker', 'gymzone', 'premium'] },
  { id: 'shopping', name: 'Shopping', essential: false, keywords: ['shop', 'store', 'mart', 'gadget', 'boutique', 'online order'] },
  { id: 'entertainment', name: 'Entertainment', essential: false, keywords: ['cinema', 'arcade', 'concert', 'game', 'ticket'] },
  { id: 'income', name: 'Income', essential: false, keywords: ['salary', 'payroll', 'paycheck', 'deposit from employer'] },
  { id: 'transfer', name: 'Transfer', essential: false, keywords: ['transfer', 'card payment', 'card repayment', 'payment thank you', 'credit card payment'] },
  { id: 'refund', name: 'Refund', essential: false, keywords: ['refund', 'reversal', 'chargeback', 'return credit'] },
  { id: 'other', name: 'Other', essential: false, keywords: [] },
];

export function defaultCategoryConfig(): CategoryConfig {
  return { categories: DEFAULT_CATEGORIES.map((c) => ({ ...c, keywords: [...c.keywords] })), merchantOverrides: {} };
}

export function normalizeMerchant(description: string): string {
  return description
    .toLowerCase()
    .replace(/\b(refund|reversal|return)\b/g, ' ')
    .replace(/[#*]?\d{2,}/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rule-based categorizer. Order: merchant override, then category keyword order. Unknown -> 'other'. */
export function categorize(description: string, config: CategoryConfig, amountCents?: number): string {
  const merchant = normalizeMerchant(description);
  const override = config.merchantOverrides[merchant];
  if (override && config.categories.some((c) => c.id === override)) return override;
  const lower = description.toLowerCase();
  // Refund/transfer wording wins over merchant words (e.g. "Cafe Moth refund").
  for (const id of ['transfer', 'refund']) {
    const def = config.categories.find((c) => c.id === id);
    if (def?.keywords.some((k) => lower.includes(k))) return id;
  }
  for (const c of config.categories) {
    if (c.id === 'transfer' || c.id === 'refund') continue;
    if (c.keywords.some((k) => k && lower.includes(k))) return c.id;
  }
  if (amountCents !== undefined && amountCents > 0) return 'income';
  return 'other';
}

/** Edit helpers return new configs, never mutate. */
export function setMerchantCategory(config: CategoryConfig, description: string, categoryId: string): CategoryConfig {
  return { ...config, merchantOverrides: { ...config.merchantOverrides, [normalizeMerchant(description)]: categoryId } };
}

export function upsertCategory(config: CategoryConfig, def: CategoryDef): CategoryConfig {
  const exists = config.categories.some((c) => c.id === def.id);
  return {
    ...config,
    categories: exists ? config.categories.map((c) => (c.id === def.id ? def : c)) : [...config.categories, def],
  };
}

export function isEssential(categoryId: string, config: CategoryConfig): boolean {
  return config.categories.find((c) => c.id === categoryId)?.essential ?? false;
}

/** Re-apply the categorizer to every transaction. */
export function recategorizeAll<T extends { description: string; amountCents: number; category: string }>(
  txs: T[],
  config: CategoryConfig,
): T[] {
  return txs.map((t) => ({ ...t, category: categorize(t.description, config, t.amountCents) }));
}
