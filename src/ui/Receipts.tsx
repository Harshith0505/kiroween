import { isRefund } from '../finance';
import type { Transaction } from '../finance';
import type { Mutation } from '../mutation';
import { formatMoney } from '../util';
import { titleOf } from './lines';

/**
 * Receipt slips for the Status view and the Ledger. Presentation only: every mark comes from existing data.
 * - EVIDENCE: the transaction id is in `evidence.txIds` of an active, non-benign mutation (the most severe one wins).
 * - Over limit: a money-out transaction this period in a category listed in `health.overBudgetCategories`.
 * - Refund: `isRefund` from the finance module. Income: any other money in. Transfer: the transfer category.
 */
export type SlipKind = 'purchase' | 'refund' | 'income' | 'transfer';

export function slipKind(t: Transaction): SlipKind {
  if (t.category === 'transfer') return 'transfer';
  if (isRefund(t)) return 'refund';
  if (t.amountCents > 0) return 'income';
  return 'purchase';
}

const KIND_LABEL: Record<SlipKind, string> = { purchase: '', refund: 'Refund', income: 'Money in', transfer: 'Transfer' };

/** Transaction id to the mutation that cites it as evidence. Severity first, so a receipt names its worst charge. */
export function evidenceIndex(mutations: Mutation[]): Map<string, Mutation> {
  const map = new Map<string, Mutation>();
  const bad = mutations.filter((m) => !m.benign).sort((a, b) => b.severity - a.severity || b.evidence.count - a.evidence.count || a.id.localeCompare(b.id));
  for (const m of bad) for (const id of m.evidence.txIds) if (!map.has(id)) map.set(id, m);
  return map;
}

/** Money-out transactions of this period that sit in an over-limit category. */
export function overLimitIds(txs: readonly Transaction[], overCats: readonly string[]): Set<string> {
  const over = new Set(overCats);
  return new Set(txs.filter((t) => t.amountCents < 0 && over.has(t.category)).map((t) => t.id));
}

export interface SlipProps {
  t: Transaction;
  category: string;
  evidence?: Mutation;
  overLimit?: boolean;
  /** Replaces the category chip, e.g. the Ledger's category select. */
  categoryControl?: React.ReactNode;
  actions?: React.ReactNode;
  /** Location text to show on the slip (Ledger and Atlas only). */
  place?: string;
  /** Extra content under the slip, e.g. the Ledger's inline location editor. */
  below?: React.ReactNode;
  as?: 'li' | 'div';
  className?: string;
  id?: string;
}

export function ReceiptSlip({ t, category, evidence, overLimit, categoryControl, actions, place, below, as = 'li', className, id }: SlipProps) {
  const kind = slipKind(t);
  const Tag = as;
  return (
    <Tag id={id} className={`slip kind-${kind} ${evidence ? 'is-evidence' : ''} ${overLimit && !evidence ? 'is-over' : ''} ${className ?? ''}`}>
      <div className="slip-main">
        <span className="slip-merchant">{t.description}</span>
        <span className={`slip-amt num ${t.amountCents > 0 ? 'in' : ''}`}>{formatMoney(t.amountCents)}</span>
      </div>
      <div className="slip-meta">
        <span className="slip-date num">{t.date}</span>
        {categoryControl ?? <span className="slip-cat">{category}</span>}
        {place && (
          <span className="slip-place" title="Location (text kept in this browser)">
            {place}
          </span>
        )}
        {kind !== 'purchase' && !category.toLowerCase().includes(KIND_LABEL[kind].toLowerCase()) && <span className={`slip-kind kind-${kind}`}>{KIND_LABEL[kind]}</span>}
        {evidence ? (
          <span className="stamp" title={`Cited as evidence for ${titleOf(evidence)}`}>
            <b>Evidence</b> {titleOf(evidence)}
          </span>
        ) : (
          overLimit && <span className="slip-note">Over the {category} limit</span>
        )}
      </div>
      {actions && <span className="slip-actions">{actions}</span>}
      {below}
    </Tag>
  );
}
