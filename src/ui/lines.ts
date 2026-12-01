import type { Mutation } from '../mutation';
import type { PersonalityId, Reaction } from '../pet';
import { rng } from '../util';

/** Display titles shown when a body part is inspected. */
export const MUTATION_TITLES: Record<string, string> = {
  'caffeine-eyes': 'CAFFEINE EYES',
  'impulse-horns': 'IMPULSE HORNS',
  'subscription-tentacles': 'SUBSCRIPTION PARASITE',
  'delivery-jaws': 'DELIVERY JAWS AND CLAWS',
  'hypnotic-eyes': 'HYPNOTIC EYES',
  'nocturnal-wings': 'NOCTURNAL WINGS',
  'impulse-imp': 'IMPULSE IMP',
  'weekend-wraith': 'WEEKEND WRAITH',
  'gaming-gremlin': 'GAMING GREMLIN',
  'restaurant-revenant': 'RESTAURANT REVENANT',
  'healthy-halo': 'HEALTHY HALO',
  'healthy-treasure': 'TREASURE HOARD',
};

export const titleOf = (m: Mutation): string => MUTATION_TITLES[m.id] ?? m.name.toUpperCase();

export const HATCH_LINES = [
  'INITIALIZING FINANCIAL SPECIMEN...',
  'Analyzing questionable life decisions...',
  'Detecting suspicious amounts of caffeine...',
  'Something has awakened inside your wallet.',
];

type Table = Record<PersonalityId, string[]>;

const POKE: Table = {
  'sarcastic-accountant': ['Poke logged. Billable at zero.', 'Yes? I am reconciling.', 'That is a touch, not a transaction.'],
  'chaotic-goblin': ['Hee! Again!', 'Boop received. Cackle deployed.', 'Poke me, I dare you. Oh, you did.'],
  'passive-aggressive-ghost': ['Oh. You noticed me. How nice.', 'I was fine in the dark, but sure.', 'Poke. Noted. Remembered.'],
  'dramatic-victorian-demon': ['Unhand me, mortal, ere I swoon!', 'A touch! The candles gutter!', 'Thy finger offends the void.'],
  'corporate-lich': ['Per my last poke, I am in a meeting.', 'Poke acknowledged. Ticket opened.'],
};

const ANNOYED: Table = {
  'sarcastic-accountant': ['Stop poking. This is a formal complaint.', 'One more poke and I file paperwork.'],
  'chaotic-goblin': ['STOP IT. Okay do it once more. No. STOP.', 'I will bite the finger. Gently. Probably.'],
  'passive-aggressive-ghost': ['I said nothing, but I felt every poke.', 'It is fine. Everything is fine. Stop.'],
  'dramatic-victorian-demon': ['Enough! I am no mere pocket curio!', 'The poking! It is tyranny!'],
  'corporate-lich': ['Please route further pokes through the proper channel.', 'This is the third poke. A formal review has been scheduled.'],
};

const FEED: Table = {
  'sarcastic-accountant': ['A snack. Deductible, I assume.'],
  'chaotic-goblin': ['Nom nom. Receipts taste best.'],
  'passive-aggressive-ghost': ['How thoughtful. Eventually.'],
  'dramatic-victorian-demon': ['A feast! The coffers of my heart swell.'],
  'corporate-lich': ['Snack received. Logging it under team morale.'],
};

const COMFORT: Table = {
  'sarcastic-accountant': ['Comfort accepted. Trust adjusted upward.'],
  'chaotic-goblin': ['Warm. Tingly. Suspicious. Good.'],
  'passive-aggressive-ghost': ['That was almost kind of you.'],
  'dramatic-victorian-demon': ['A tender hand upon my horrid brow.'],
  'corporate-lich': ['Comfort noted. Synergy adjusted upward.'],
};

const SLEEP: Table = {
  'sarcastic-accountant': ['Closing the books for the night.'],
  'chaotic-goblin': ['Nap time. Do not count the coins.'],
  'passive-aggressive-ghost': ['Finally, some peace. Not that you asked.'],
  'dramatic-victorian-demon': ['I retire to my velvet crypt.'],
  'corporate-lich': ['Going offline. Out of office until further notice.'],
};

const WAKE: Table = {
  'sarcastic-accountant': ['Back to work. The ledger has not moved.'],
  'chaotic-goblin': ['AWAKE! What did I miss?'],
  'passive-aggressive-ghost': ['Oh. You woke me. Lovely.'],
  'dramatic-victorian-demon': ['I rise! Again! Woe!'],
  'corporate-lich': ['Back online. Circling back to everything.'],
};

const REACT: Record<Reaction['kind'], Table> = {
  ignored: {
    'sarcastic-accountant': ['Income or transfer. I do not judge those.'],
    'chaotic-goblin': ['Money moved around. Not my snack.'],
    'passive-aggressive-ghost': ['A neutral entry. How rare.'],
    'dramatic-victorian-demon': ['A ledger entry of no consequence.'],
    'corporate-lich': ['Income or transfer. Noted for the file, no action required.'],
  },
  refund: {
    'sarcastic-accountant': ['A refund. I will net that against the original.'],
    'chaotic-goblin': ['Money came BACK. I like this one.'],
    'passive-aggressive-ghost': ['A refund. Almost like it never happened.'],
    'dramatic-victorian-demon': ['Restitution! The gods relent!'],
    'corporate-lich': ['A refund. Per policy, I will net that against the original.'],
  },
  essential: {
    'sarcastic-accountant': ['Essentials are essential. Logged without comment.'],
    'chaotic-goblin': ['Needs are not sins. Carry on.'],
    'passive-aggressive-ghost': ['A necessary expense. No notes.'],
    'dramatic-victorian-demon': ['A noble necessity. I bow.'],
    'corporate-lich': ['An essential expense. No memo required.'],
  },
  spend: {
    'sarcastic-accountant': ['Another entry. The ledger remembers.', 'Logged. Pace updated.'],
    'chaotic-goblin': ['Ooh, new spending. Tasty.', 'Crunch. That went somewhere.'],
    'passive-aggressive-ghost': ['Oh, that. Sure. Go ahead.', 'Added. I will not mention it.'],
    'dramatic-victorian-demon': ['Another coin to the abyss!', 'Behold, a fresh wound in the purse.'],
    'corporate-lich': ['Entry received. Adding to the quarterly deck.', 'Logged. Please see the updated pace.'],
  },
  'big-spend': {
    'sarcastic-accountant': ['That is a large entry. Pace recalculated.'],
    'chaotic-goblin': ['WHOA. Big gulp of money.'],
    'passive-aggressive-ghost': ['Quite a purchase. I am sure it was worth it.'],
    'dramatic-victorian-demon': ['A great sum! The candles shudder!'],
    'corporate-lich': ['URGENT: a large entry has been logged. Pace recalculated.'],
  },
};

export const LINES = { POKE, ANNOYED, FEED, COMFORT, SLEEP, WAKE, REACT };

export function pickLine(t: string[], seed: string | number): string {
  return t[Math.floor(rng(seed)() * t.length)];
}

export const LOADING_NOTE = 'Not financial advice. Fictional characters, real arithmetic.';
