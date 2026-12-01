import type { PersonalityId, Stage } from '../pet';

export interface Template {
  id: string;
  topic: string;
  /** True when the line comments on discretionary spending. Roast lines target spending, never the person. */
  roast: boolean;
  personality: PersonalityId | '*';
  stages?: Stage[];
  /** Fact keys that must exist besides the {placeholders} in the text. */
  needs?: string[];
  text: string;
}

const S = 'sarcastic-accountant';
const C = 'chaotic-goblin';
const P = 'passive-aggressive-ghost';
const D = 'dramatic-victorian-demon';
const L = 'corporate-lich';

export const TEMPLATES: Template[] = [
  // coffee
  { id: 'coffee-1', topic: 'coffee', roast: true, personality: S, text: '{coffeeAmount} at the coffee shop. Again. I hope they name a chair after you.' },
  { id: 'coffee-2', topic: 'coffee', roast: true, personality: S, text: '{coffeeCount} coffee purchases, {coffeeTotal} in total. The beans send their regards.' },
  { id: 'coffee-3', topic: 'coffee', roast: true, personality: C, text: 'BEAN JUICE x{coffeeCount}! {coffeeTotal}! My eyes are vibrating and it is your fault, kindly.' },
  { id: 'coffee-4', topic: 'coffee', roast: true, personality: P, text: 'Oh, {coffeeMerchant} again. {coffeeAmount}. No, it is fine. I am only a ghost.' },
  { id: 'coffee-5', topic: 'coffee', roast: true, personality: D, text: 'Behold! {coffeeTotal} poured into the black chalice of {coffeeMerchant}, {coffeeCount} times!' },
  { id: 'coffee-6', topic: 'coffee', roast: true, personality: L, text: 'MEMO: {coffeeCount} coffee purchases, {coffeeTotal} total. Please circle back on this line item.' },
  // delivery
  { id: 'delivery-1', topic: 'delivery', roast: true, personality: S, text: '{deliveryCount} delivery orders, {deliveryTotal}. Your kitchen filed a missing person report.' },
  { id: 'delivery-2', topic: 'delivery', roast: true, personality: C, text: 'CHOMP CHOMP! {deliveryMerchant} knocked {deliveryCount} times and I ate every knock!' },
  { id: 'delivery-3', topic: 'delivery', roast: true, personality: P, text: '{deliveryTotal} on delivery. The stove and I will just sit here in the dark.' },
  { id: 'delivery-4', topic: 'delivery', roast: true, personality: D, text: 'Alas, {deliveryCount} feasts carried to your door by {deliveryMerchant}. The stove weeps.' },
  { id: 'delivery-5', topic: 'delivery', roast: true, personality: L, text: 'Per my last memo: {deliveryCount} delivery orders, {deliveryTotal}. Kindly align the kitchen with stakeholders.' },
  // subscriptions
  { id: 'subs-1', topic: 'subscriptions', roast: true, personality: S, needs: ['subCount'], text: 'Your subscriptions have formed a small religious organization.' },
  { id: 'subs-2', topic: 'subscriptions', roast: true, personality: S, text: '{subCount} recurring charges, about {subMonthly} per month. Auditing them is free.' },
  { id: 'subs-3', topic: 'subscriptions', roast: true, personality: C, text: 'TENTACLES! {subCount} of them! Each one invoices you monthly, {subMonthly} total!' },
  { id: 'subs-4', topic: 'subscriptions', roast: true, personality: P, text: 'I counted {subCount} subscriptions. I am sure you use all of them. I am sure.' },
  { id: 'subs-5', topic: 'subscriptions', roast: true, personality: D, text: 'A congregation of {subCount} recurring charges, {subMonthly} monthly tithe. Sing, wallet, sing!' },
  { id: 'subs-6', topic: 'subscriptions', roast: true, personality: L, text: 'REMINDER: {subCount} recurring charges, about {subMonthly} per month. Quarterly review is now due.' },
  // shopping
  { id: 'shop-1', topic: 'shopping', roast: true, personality: S, text: '{shopCount} shopping purchases, {shopTotal}. The cart seems to have a personality of its own.' },
  { id: 'shop-2', topic: 'shopping', roast: true, personality: C, text: 'SHINY THINGS! {shopMerchant}! {shopTotal}! My horns are growing!' },
  { id: 'shop-3', topic: 'shopping', roast: true, personality: P, text: '{shopMerchant} again. Do not mind me. I will be in the box it came in.' },
  { id: 'shop-4', topic: 'shopping', roast: true, personality: D, text: 'Lo, {shopTotal} offered at the altar of {shopMerchant}!' },
  { id: 'shop-5', topic: 'shopping', roast: true, personality: L, text: 'Action item: {shopCount} shopping purchases, {shopTotal}. Please take this offline with {shopMerchant}.' },
  // late night
  { id: 'late-1', topic: 'late', roast: true, personality: S, text: '{lateCount} purchases after 23:00. Midnight checkout is a spending decision with bad lighting.' },
  { id: 'late-2', topic: 'late', roast: true, personality: C, text: 'WINGS! {lateCount} night purchases! We fly when the receipts glow!' },
  { id: 'late-3', topic: 'late', roast: true, personality: P, text: 'Awake at midnight again with {lateCount} purchases. I was not sleeping either.' },
  { id: 'late-4', topic: 'late', roast: true, personality: D, text: 'In the witching hour, {lateCount} transactions did stir. The moon is appalled.' },
  { id: 'late-5', topic: 'late', roast: true, personality: L, text: 'HR NOTICE: {lateCount} purchases after 23:00. Core hours for spending are 09:00 to 17:00.' },
  // essentials: never roasted
  { id: 'ess-1', topic: 'essentials', roast: false, personality: '*', text: 'Rent, food, transit and medicine are not sins. {essTotal} of necessities is simply the price of being alive.' },
  { id: 'ess-2', topic: 'essentials', roast: false, personality: '*', text: 'I do not judge essentials. Your {essTotal} of must-haves has my full respect.' },
  // healthy
  { id: 'healthy-1', topic: 'healthy', roast: false, personality: '*', stages: ['ghost'], needs: ['healthy'], text: 'YOU HAVE FED ME WELL, HUMAN.' },
  { id: 'healthy-2', topic: 'healthy', roast: false, personality: '*', stages: ['ghost'], needs: ['healthy'], text: 'Budget at {utilPct} and pace at {pacePct}. I am almost embarrassingly translucent.' },
  // stage commentary
  { id: 'glitch-1', topic: 'stage', roast: false, personality: '*', stages: ['glitching'], text: 'Pixels are slipping. Spending pace is {pacePct} of budget.' },
  { id: 'mutated-1', topic: 'stage', roast: false, personality: '*', stages: ['mutated'], text: 'I have grown things. The budget is {utilPct} used and the pace is {pacePct}.' },
  // possession
  { id: 'poss-1', topic: 'possession', roast: true, personality: '*', stages: ['possession'], text: 'I AM THE FREE TRIAL YOU FORGOT TO CANCEL.', needs: ['subCount'] },
  { id: 'poss-2', topic: 'possession', roast: false, personality: '*', stages: ['possession'], text: 'ERROR 666: WALLET INTEGRITY COMPROMISED.' },
  { id: 'poss-3', topic: 'possession', roast: false, personality: '*', stages: ['possession'], text: 'THE BUDGET IS {utilPct} CONSUMED. AN EXORCISM IS AVAILABLE.' },
  // generic
  { id: 'generic-1', topic: 'generic', roast: false, personality: '*', text: 'I am here. {txCount} transactions on the ledger this period.' },
  { id: 'generic-2', topic: 'generic', roast: false, personality: '*', text: 'Poke me again if you must. The numbers are only numbers.' },
];
