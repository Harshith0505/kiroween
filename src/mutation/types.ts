import type { Budget, BudgetPeriod, CategoryConfig, Cents, FinanceSummary, HealthReport, RecurringCharge, Transaction } from '../finance';

/** Everything derived from real transactions that mutations, dialogue and events read. Built once, never mutated. */
export interface AnalysisContext {
  asOf: string;
  period: BudgetPeriod;
  budget: Budget;
  config: CategoryConfig;
  /** The whole ledger, for evidence that spans periods (recurring charges). */
  ledger: Transaction[];
  /** Transactions inside the period. */
  txs: Transaction[];
  summary: FinanceSummary;
  health: HealthReport;
  recurring: RecurringCharge[];
  lateNight: number;
  /** True when enough transactions carry a time of day to trust late-night logic. */
  timestampsReliable: boolean;
  /** Discretionary spend divided by the monthly discretionary budget. */
  utilization: number;
}

export interface MutationEvidence {
  summary: string;
  totalCents: Cents;
  count: number;
  merchants: string[];
  txIds: string[];
}

export interface RecoveryAction {
  id: string;
  label: string;
  description: string;
}

export interface PersonalityEffect {
  mood: number;
  energy: number;
  traits: string[];
}

export type Severity = 1 | 2 | 3;

export interface Mutation {
  id: string;
  name: string;
  severity: Severity;
  /** Sprite layer ids consumed by the renderer. */
  layers: string[];
  animations: string[];
  personality: PersonalityEffect;
  evidence: MutationEvidence;
  recovery: RecoveryAction;
  /** True for the positive mutations (halo, treasure). */
  benign: boolean;
  /** Which part of the creature shows it, in words. */
  bodyPart: string;
  /** The detection rule in plain language, with the same thresholds the detector uses. */
  rule: string;
  /** What one matching transaction is called, for example "coffee purchase". */
  countsAs: string;
  /** Why this mutation is on the creature now, built from the evidence. */
  reason: string;
}

export interface MutationDef {
  id: string;
  name: string;
  benign: boolean;
  bodyPart: string;
  rule: string;
  countsAs: string;
  layers: string[];
  animations: string[];
  personality: PersonalityEffect;
  recovery: RecoveryAction;
  /** Criteria. Returns severity and evidence, or null when the mutation does not apply. */
  detect(ctx: AnalysisContext): { severity: Severity; evidence: MutationEvidence } | null;
}
