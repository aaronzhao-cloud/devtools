/**
 * Password generator toolkit — pure functions shared by the browser component and Node tests.
 * Random passwords (rejection sampling on crypto.getRandomValues), EFF passphrases, PINs,
 * entropy / strength / crack-time estimates. No DOM access; nothing leaves the browser.
 */

/**
 * EFF Short Wordlist #1 (1,296 words, 10.34 bits per word).
 * Source: https://www.eff.org/files/2016/09/08/eff_short_wordlist_1.txt
 * Chosen for short, distinct, easy-to-type words; used for local passphrase generation only.
 */
export const PASSPHRASE_WORDS: string[] = [
  'acid', 'acorn', 'acre', 'acts', 'afar', 'affix', 'aged', 'agent', 'agile', 'aging',
  'agony', 'ahead', 'aide', 'aids', 'aim', 'ajar', 'alarm', 'alias', 'alibi', 'alien',
  'alike', 'alive', 'aloe', 'aloft', 'aloha', 'alone', 'amend', 'amino', 'ample', 'amuse',
  'angel', 'anger', 'angle', 'ankle', 'apple', 'april', 'apron', 'aqua', 'area', 'arena',
  'argue', 'arise', 'armed', 'armor', 'army', 'aroma', 'array', 'arson', 'art', 'ashen',
  'ashes', 'atlas', 'atom', 'attic', 'audio', 'avert', 'avoid', 'awake', 'award', 'awoke',
  'axis', 'bacon', 'badge', 'bagel', 'baggy', 'baked', 'baker', 'balmy', 'banjo', 'barge',
  'barn', 'bash', 'basil', 'bask', 'batch', 'bath', 'baton', 'bats', 'blade', 'blank',
  'blast', 'blaze', 'bleak', 'blend', 'bless', 'blimp', 'blink', 'bloat', 'blob', 'blog',
  'blot', 'blunt', 'blurt', 'blush', 'boast', 'boat', 'body', 'boil', 'bok', 'bolt',
  'boned', 'boney', 'bonus', 'bony', 'book', 'booth', 'boots', 'boss', 'botch', 'both',
  'boxer', 'breed', 'bribe', 'brick', 'bride', 'brim', 'bring', 'brink', 'brisk', 'broad',
  'broil', 'broke', 'brook', 'broom', 'brush', 'buck', 'bud', 'buggy', 'bulge', 'bulk',
  'bully', 'bunch', 'bunny', 'bunt', 'bush', 'bust', 'busy', 'buzz', 'cable', 'cache',
  'cadet', 'cage', 'cake', 'calm', 'cameo', 'canal', 'candy', 'cane', 'canon', 'cape',
  'card', 'cargo', 'carol', 'carry', 'carve', 'case', 'cash', 'cause', 'cedar', 'chain',
  'chair', 'chant', 'chaos', 'charm', 'chase', 'cheek', 'cheer', 'chef', 'chess', 'chest',
  'chew', 'chief', 'chili', 'chill', 'chip', 'chomp', 'chop', 'chow', 'chuck', 'chump',
  'chunk', 'churn', 'chute', 'cider', 'cinch', 'city', 'civic', 'civil', 'clad', 'claim',
  'clamp', 'clap', 'clash', 'clasp', 'class', 'claw', 'clay', 'clean', 'clear', 'cleat',
  'cleft', 'clerk', 'click', 'cling', 'clink', 'clip', 'cloak', 'clock', 'clone', 'cloth',
  'cloud', 'clump', 'coach', 'coast', 'coat', 'cod', 'coil', 'coke', 'cola', 'cold',
  'colt', 'coma', 'come', 'comic', 'comma', 'cone', 'cope', 'copy', 'coral', 'cork',
  'cost', 'cot', 'couch', 'cough', 'cover', 'cozy', 'craft', 'cramp', 'crane', 'crank',
  'crate', 'crave', 'crawl', 'crazy', 'creme', 'crepe', 'crept', 'crib', 'cried', 'crisp',
  'crook', 'crop', 'cross', 'crowd', 'crown', 'crumb', 'crush', 'crust', 'cub', 'cult',
  'cupid', 'cure', 'curl', 'curry', 'curse', 'curve', 'curvy', 'cushy', 'cut', 'cycle',
  'dab', 'dad', 'daily', 'dairy', 'daisy', 'dance', 'dandy', 'darn', 'dart', 'dash',
  'data', 'date', 'dawn', 'deaf', 'deal', 'dean', 'debit', 'debt', 'debug', 'decaf',
  'decal', 'decay', 'deck', 'decor', 'decoy', 'deed', 'delay', 'denim', 'dense', 'dent',
  'depth', 'derby', 'desk', 'dial', 'diary', 'dice', 'dig', 'dill', 'dime', 'dimly',
  'diner', 'dingy', 'disco', 'dish', 'disk', 'ditch', 'ditzy', 'dizzy', 'dock', 'dodge',
  'doing', 'doll', 'dome', 'donor', 'donut', 'dose', 'dot', 'dove', 'down', 'dowry',
  'doze', 'drab', 'drama', 'drank', 'draw', 'dress', 'dried', 'drift', 'drill', 'drive',
  'drone', 'droop', 'drove', 'drown', 'drum', 'dry', 'duck', 'duct', 'dude', 'dug',
  'duke', 'duo', 'dusk', 'dust', 'duty', 'dwarf', 'dwell', 'eagle', 'early', 'earth',
  'easel', 'east', 'eaten', 'eats', 'ebay', 'ebony', 'ebook', 'echo', 'edge', 'eel',
  'eject', 'elbow', 'elder', 'elf', 'elk', 'elm', 'elope', 'elude', 'elves', 'email',
  'emit', 'empty', 'emu', 'enter', 'entry', 'envoy', 'equal', 'erase', 'error', 'erupt',
  'essay', 'etch', 'evade', 'even', 'evict', 'evil', 'evoke', 'exact', 'exit', 'fable',
  'faced', 'fact', 'fade', 'fall', 'false', 'fancy', 'fang', 'fax', 'feast', 'feed',
  'femur', 'fence', 'fend', 'ferry', 'fetal', 'fetch', 'fever', 'fiber', 'fifth', 'fifty',
  'film', 'filth', 'final', 'finch', 'fit', 'five', 'flag', 'flaky', 'flame', 'flap',
  'flask', 'fled', 'flick', 'fling', 'flint', 'flip', 'flirt', 'float', 'flock', 'flop',
  'floss', 'flyer', 'foam', 'foe', 'fog', 'foil', 'folic', 'folk', 'food', 'fool',
  'found', 'fox', 'foyer', 'frail', 'frame', 'fray', 'fresh', 'fried', 'frill', 'frisk',
  'from', 'front', 'frost', 'froth', 'frown', 'froze', 'fruit', 'gag', 'gains', 'gala',
  'game', 'gap', 'gas', 'gave', 'gear', 'gecko', 'geek', 'gem', 'genre', 'gift',
  'gig', 'gills', 'given', 'giver', 'glad', 'glass', 'glide', 'gloss', 'glove', 'glow',
  'glue', 'goal', 'going', 'golf', 'gong', 'good', 'gooey', 'goofy', 'gore', 'gown',
  'grab', 'grain', 'grant', 'grape', 'graph', 'grasp', 'grass', 'grave', 'gravy', 'gray',
  'green', 'greet', 'grew', 'grid', 'grief', 'grill', 'grip', 'grit', 'groom', 'grope',
  'growl', 'grub', 'grunt', 'guide', 'gulf', 'gulp', 'gummy', 'guru', 'gush', 'gut',
  'guy', 'habit', 'half', 'halo', 'halt', 'happy', 'harm', 'hash', 'hasty', 'hatch',
  'hate', 'haven', 'hazel', 'hazy', 'heap', 'heat', 'heave', 'hedge', 'hefty', 'help',
  'herbs', 'hers', 'hub', 'hug', 'hula', 'hull', 'human', 'humid', 'hump', 'hung',
  'hunk', 'hunt', 'hurry', 'hurt', 'hush', 'hut', 'ice', 'icing', 'icon', 'icy',
  'igloo', 'image', 'ion', 'iron', 'islam', 'issue', 'item', 'ivory', 'ivy', 'jab',
  'jam', 'jaws', 'jazz', 'jeep', 'jelly', 'jet', 'jiffy', 'job', 'jog', 'jolly',
  'jolt', 'jot', 'joy', 'judge', 'juice', 'juicy', 'july', 'jumbo', 'jump', 'junky',
  'juror', 'jury', 'keep', 'keg', 'kept', 'kick', 'kilt', 'king', 'kite', 'kitty',
  'kiwi', 'knee', 'knelt', 'koala', 'kung', 'ladle', 'lady', 'lair', 'lake', 'lance',
  'land', 'lapel', 'large', 'lash', 'lasso', 'last', 'latch', 'late', 'lazy', 'left',
  'legal', 'lemon', 'lend', 'lens', 'lent', 'level', 'lever', 'lid', 'life', 'lift',
  'lilac', 'lily', 'limb', 'limes', 'line', 'lint', 'lion', 'lip', 'list', 'lived',
  'liver', 'lunar', 'lunch', 'lung', 'lurch', 'lure', 'lurk', 'lying', 'lyric', 'mace',
  'maker', 'malt', 'mama', 'mango', 'manor', 'many', 'map', 'march', 'mardi', 'marry',
  'mash', 'match', 'mate', 'math', 'moan', 'mocha', 'moist', 'mold', 'mom', 'moody',
  'mop', 'morse', 'most', 'motor', 'motto', 'mount', 'mouse', 'mousy', 'mouth', 'move',
  'movie', 'mower', 'mud', 'mug', 'mulch', 'mule', 'mull', 'mumbo', 'mummy', 'mural',
  'muse', 'music', 'musky', 'mute', 'nacho', 'nag', 'nail', 'name', 'nanny', 'nap',
  'navy', 'near', 'neat', 'neon', 'nerd', 'nest', 'net', 'next', 'niece', 'ninth',
  'nutty', 'oak', 'oasis', 'oat', 'ocean', 'oil', 'old', 'olive', 'omen', 'onion',
  'only', 'ooze', 'opal', 'open', 'opera', 'opt', 'otter', 'ouch', 'ounce', 'outer',
  'oval', 'oven', 'owl', 'ozone', 'pace', 'pagan', 'pager', 'palm', 'panda', 'panic',
  'pants', 'panty', 'paper', 'park', 'party', 'pasta', 'patch', 'path', 'patio', 'payer',
  'pecan', 'penny', 'pep', 'perch', 'perky', 'perm', 'pest', 'petal', 'petri', 'petty',
  'photo', 'plank', 'plant', 'plaza', 'plead', 'plot', 'plow', 'pluck', 'plug', 'plus',
  'poach', 'pod', 'poem', 'poet', 'pogo', 'point', 'poise', 'poker', 'polar', 'polio',
  'polka', 'polo', 'pond', 'pony', 'poppy', 'pork', 'poser', 'pouch', 'pound', 'pout',
  'power', 'prank', 'press', 'print', 'prior', 'prism', 'prize', 'probe', 'prong', 'proof',
  'props', 'prude', 'prune', 'pry', 'pug', 'pull', 'pulp', 'pulse', 'puma', 'punch',
  'punk', 'pupil', 'puppy', 'purr', 'purse', 'push', 'putt', 'quack', 'quake', 'query',
  'quiet', 'quill', 'quilt', 'quit', 'quota', 'quote', 'rabid', 'race', 'rack', 'radar',
  'radio', 'raft', 'rage', 'raid', 'rail', 'rake', 'rally', 'ramp', 'ranch', 'range',
  'rank', 'rant', 'rash', 'raven', 'reach', 'react', 'ream', 'rebel', 'recap', 'relax',
  'relay', 'relic', 'remix', 'repay', 'repel', 'reply', 'rerun', 'reset', 'rhyme', 'rice',
  'rich', 'ride', 'rigid', 'rigor', 'rinse', 'riot', 'ripen', 'rise', 'risk', 'ritzy',
  'rival', 'river', 'roast', 'robe', 'robin', 'rock', 'rogue', 'roman', 'romp', 'rope',
  'rover', 'royal', 'ruby', 'rug', 'ruin', 'rule', 'runny', 'rush', 'rust', 'rut',
  'sadly', 'sage', 'said', 'saint', 'salad', 'salon', 'salsa', 'salt', 'same', 'sandy',
  'santa', 'satin', 'sauna', 'saved', 'savor', 'sax', 'say', 'scale', 'scam', 'scan',
  'scare', 'scarf', 'scary', 'scoff', 'scold', 'scoop', 'scoot', 'scope', 'score', 'scorn',
  'scout', 'scowl', 'scrap', 'scrub', 'scuba', 'scuff', 'sect', 'sedan', 'self', 'send',
  'sepia', 'serve', 'set', 'seven', 'shack', 'shade', 'shady', 'shaft', 'shaky', 'sham',
  'shape', 'share', 'sharp', 'shed', 'sheep', 'sheet', 'shelf', 'shell', 'shine', 'shiny',
  'ship', 'shirt', 'shock', 'shop', 'shore', 'shout', 'shove', 'shown', 'showy', 'shred',
  'shrug', 'shun', 'shush', 'shut', 'shy', 'sift', 'silk', 'silly', 'silo', 'sip',
  'siren', 'sixth', 'size', 'skate', 'skew', 'skid', 'skier', 'skies', 'skip', 'skirt',
  'skit', 'sky', 'slab', 'slack', 'slain', 'slam', 'slang', 'slash', 'slate', 'slaw',
  'sled', 'sleek', 'sleep', 'sleet', 'slept', 'slice', 'slick', 'slimy', 'sling', 'slip',
  'slit', 'slob', 'slot', 'slug', 'slum', 'slurp', 'slush', 'small', 'smash', 'smell',
  'smile', 'smirk', 'smog', 'snack', 'snap', 'snare', 'snarl', 'sneak', 'sneer', 'sniff',
  'snore', 'snort', 'snout', 'snowy', 'snub', 'snuff', 'speak', 'speed', 'spend', 'spent',
  'spew', 'spied', 'spill', 'spiny', 'spoil', 'spoke', 'spoof', 'spool', 'spoon', 'sport',
  'spot', 'spout', 'spray', 'spree', 'spur', 'squad', 'squat', 'squid', 'stack', 'staff',
  'stage', 'stain', 'stall', 'stamp', 'stand', 'stank', 'stark', 'start', 'stash', 'state',
  'stays', 'steam', 'steep', 'stem', 'step', 'stew', 'stick', 'sting', 'stir', 'stock',
  'stole', 'stomp', 'stony', 'stood', 'stool', 'stoop', 'stop', 'storm', 'stout', 'stove',
  'straw', 'stray', 'strut', 'stuck', 'stud', 'stuff', 'stump', 'stung', 'stunt', 'suds',
  'sugar', 'sulk', 'surf', 'sushi', 'swab', 'swan', 'swarm', 'sway', 'swear', 'sweat',
  'sweep', 'swell', 'swept', 'swim', 'swing', 'swipe', 'swirl', 'swoop', 'swore', 'syrup',
  'tacky', 'taco', 'tag', 'take', 'tall', 'talon', 'tamer', 'tank', 'taper', 'taps',
  'tarot', 'tart', 'task', 'taste', 'tasty', 'taunt', 'thank', 'thaw', 'theft', 'theme',
  'thigh', 'thing', 'think', 'thong', 'thorn', 'those', 'throb', 'thud', 'thumb', 'thump',
  'thus', 'tiara', 'tidal', 'tidy', 'tiger', 'tile', 'tilt', 'tint', 'tiny', 'trace',
  'track', 'trade', 'train', 'trait', 'trap', 'trash', 'tray', 'treat', 'tree', 'trek',
  'trend', 'trial', 'tribe', 'trick', 'trio', 'trout', 'truce', 'truck', 'trump', 'trunk',
  'try', 'tug', 'tulip', 'tummy', 'turf', 'tusk', 'tutor', 'tutu', 'tux', 'tweak',
  'tweet', 'twice', 'twine', 'twins', 'twirl', 'twist', 'uncle', 'uncut', 'undo', 'unify',
  'union', 'unit', 'untie', 'upon', 'upper', 'urban', 'used', 'user', 'usher', 'utter',
  'value', 'vapor', 'vegan', 'venue', 'verse', 'vest', 'veto', 'vice', 'video', 'view',
  'viral', 'virus', 'visa', 'visor', 'vixen', 'vocal', 'voice', 'void', 'volt', 'voter',
  'vowel', 'wad', 'wafer', 'wager', 'wages', 'wagon', 'wake', 'walk', 'wand', 'wasp',
  'watch', 'water', 'wavy', 'wheat', 'whiff', 'whole', 'whoop', 'wick', 'widen', 'widow',
  'width', 'wife', 'wifi', 'wilt', 'wimp', 'wind', 'wing', 'wink', 'wipe', 'wired',
  'wiry', 'wise', 'wish', 'wispy', 'wok', 'wolf', 'womb', 'wool', 'woozy', 'word',
  'work', 'worry', 'wound', 'woven', 'wrath', 'wreck', 'wrist', 'xerox', 'yahoo', 'yam',
  'yard', 'year', 'yeast', 'yelp', 'yield', 'yo-yo', 'yodel', 'yoga', 'yoyo', 'yummy',
  'zebra', 'zero', 'zesty', 'zippy', 'zone', 'zoom',
];

/* ------------------------------------------------------------------ */
/* Character pools & random helpers                                    */
/* ------------------------------------------------------------------ */

export type Rng = (maxExclusive: number) => number;

export const LOWER_CHARS = 'abcdefghijklmnopqrstuvwxyz';
export const UPPER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const NUMBER_CHARS = '0123456789';
export const SYMBOL_SETS: Record<'common' | 'extended', string> = {
  common: '!@#$%^&*()-_=+',
  extended: '!@#$%^&*()-_=+[]{};:,.?/~|',
};
export const AMBIGUOUS_CHARS = '0O1lI|';

export const PASSWORD_LENGTH_MIN = 4;
export const PASSWORD_LENGTH_MAX = 128;
export const PASSPHRASE_WORDS_MIN = 3;
export const PASSPHRASE_WORDS_MAX = 12;
export const PIN_LENGTH_MIN = 3;
export const PIN_LENGTH_MAX = 12;
export const BATCH_MIN = 1;
export const BATCH_MAX = 50;

export function cryptoRng(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) throw new Error('maxExclusive must be a positive integer');
  if (maxExclusive === 1) return 0;
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

/* ------------------------------------------------------------------ */
/* Random password                                                     */
/* ------------------------------------------------------------------ */

export type SymbolSetId = 'common' | 'extended';

export interface RandomPasswordOptions {
  length: number;
  lower: boolean;
  upper: boolean;
  numbers: boolean;
  symbols: boolean;
  symbolSet: SymbolSetId;
  /** Guarantee at least one character from every selected set. */
  includeEach: boolean;
  excludeAmbiguous: boolean;
  noRepeat: boolean;
  /** Extra characters the user wants removed (applied after set selection). */
  excludeChars?: string;
}

export interface CharGroup {
  id: 'lower' | 'upper' | 'numbers' | 'symbols';
  label: string;
  chars: string;
}

/** Selected character groups after look-alike and custom exclusions. */
export function passwordGroups(opts: RandomPasswordOptions): CharGroup[] {
  const excluded = new Set<string>();
  if (opts.excludeAmbiguous) for (const c of AMBIGUOUS_CHARS) excluded.add(c);
  if (opts.excludeChars) for (const c of opts.excludeChars) excluded.add(c);
  const clean = (s: string): string => Array.from(s).filter((c) => !excluded.has(c)).join('');
  const groups: CharGroup[] = [];
  if (opts.lower) groups.push({ id: 'lower', label: 'lowercase', chars: clean(LOWER_CHARS) });
  if (opts.upper) groups.push({ id: 'upper', label: 'uppercase', chars: clean(UPPER_CHARS) });
  if (opts.numbers) groups.push({ id: 'numbers', label: 'numbers', chars: clean(NUMBER_CHARS) });
  if (opts.symbols) groups.push({ id: 'symbols', label: 'symbols', chars: clean(SYMBOL_SETS[opts.symbolSet] ?? SYMBOL_SETS.common) });
  return groups.filter((g) => g.chars.length > 0);
}

export interface PoolInfo {
  groups: CharGroup[];
  pool: string;
  size: number;
}

export function randomPool(opts: RandomPasswordOptions): PoolInfo {
  const groups = passwordGroups(opts);
  const pool = groups.map((g) => g.chars).join('');
  return { groups, pool, size: pool.length };
}

export type RandomPasswordResult = { ok: true; password: string; entropyBits: number; poolSize: number } | { ok: false; error: string };

export function generateRandomPasswordChecked(opts: RandomPasswordOptions, rng: Rng = cryptoRng): RandomPasswordResult {
  const length = Math.trunc(opts.length);
  if (!Number.isFinite(length) || length < PASSWORD_LENGTH_MIN || length > PASSWORD_LENGTH_MAX) {
    return { ok: false, error: `Length must be between ${PASSWORD_LENGTH_MIN} and ${PASSWORD_LENGTH_MAX} characters.` };
  }
  const { groups, pool, size } = randomPool(opts);
  if (size === 0) {
    return { ok: false, error: 'Select at least one character type (or exclude fewer characters).' };
  }
  if (opts.includeEach && groups.length > length) {
    return { ok: false, error: `Length must be at least ${groups.length} to include every selected character type.` };
  }
  if (opts.noRepeat && size < length) {
    return {
      ok: false,
      error: `No repeated characters allows at most ${size} characters with this set — raise the pool, shorten the password, or turn the option off.`,
    };
  }

  const out: string[] = [];
  let remaining = Array.from(pool);

  if (opts.includeEach) {
    for (const g of groups) {
      const chars = Array.from(g.chars);
      const pick = chars[rng(chars.length)];
      out.push(pick);
      if (opts.noRepeat) remaining = remaining.filter((c) => c !== pick);
    }
  }

  while (out.length < length) {
    if (opts.noRepeat) {
      const idx = rng(remaining.length);
      out.push(remaining[idx]);
      remaining.splice(idx, 1);
    } else {
      out.push(remaining[rng(remaining.length)]);
    }
  }

  shuffle(out, rng);
  const password = out.join('');
  return { ok: true, password, entropyBits: entropyBitsForRandom(opts), poolSize: size };
}

export function generateRandomPassword(opts: RandomPasswordOptions, rng: Rng = cryptoRng): string {
  const res = generateRandomPasswordChecked(opts, rng);
  if (!res.ok) throw new Error(res.error);
  return res.password;
}

/** Entropy in bits for the configured pool (exact for no-repeat by removing drawn chars). */
export function entropyBitsForRandom(opts: RandomPasswordOptions): number {
  const { size } = randomPool(opts);
  const length = Math.max(0, Math.min(Math.trunc(opts.length), size));
  if (size === 0 || length === 0) return 0;
  if (opts.noRepeat) {
    let bits = 0;
    for (let i = 0; i < length; i++) bits += Math.log2(size - i);
    return bits;
  }
  return length * Math.log2(size);
}

/* ------------------------------------------------------------------ */
/* Passphrase                                                          */
/* ------------------------------------------------------------------ */

export type PassphraseSeparator = '-' | ' ' | '.' | '_' | '';
export const PASSPHRASE_SEPARATORS: { id: PassphraseSeparator; label: string }[] = [
  { id: '-', label: 'Hyphen  word-word-word' },
  { id: ' ', label: 'Space  word word word' },
  { id: '.', label: 'Dot  word.word.word' },
  { id: '_', label: 'Underscore  word_word_word' },
  { id: '', label: 'None  wordwordword' },
];

export interface PassphraseOptions {
  words: number;
  separator: PassphraseSeparator;
  capitalize: boolean;
  number: boolean;
}

export const PASSPHRASE_BITS_PER_WORD = Math.log2(1296);

export function passphraseBitsPerWord(): number {
  return Math.log2(PASSPHRASE_WORDS.length);
}

export function entropyBitsForPassphrase(opts: PassphraseOptions): number {
  const words = Math.max(0, Math.min(Math.trunc(opts.words), PASSPHRASE_WORDS.length));
  return words * Math.log2(PASSPHRASE_WORDS.length) + (opts.number ? Math.log2(100) : 0);
}

export type PassphraseResult = { ok: true; passphrase: string; entropyBits: number } | { ok: false; error: string };

export function generatePassphraseChecked(opts: PassphraseOptions, rng: Rng = cryptoRng): PassphraseResult {
  const words = Math.trunc(opts.words);
  if (!Number.isFinite(words) || words < PASSPHRASE_WORDS_MIN || words > PASSPHRASE_WORDS_MAX) {
    return { ok: false, error: `Word count must be between ${PASSPHRASE_WORDS_MIN} and ${PASSPHRASE_WORDS_MAX}.` };
  }
  const picked: string[] = [];
  for (let i = 0; i < words; i++) {
    let w = PASSPHRASE_WORDS[rng(PASSPHRASE_WORDS.length)];
    if (opts.capitalize) w = w.charAt(0).toUpperCase() + w.slice(1);
    picked.push(w);
  }
  let text = picked.join(opts.separator);
  if (opts.number) {
    const n = String(rng(100)).padStart(2, '0');
    text += opts.separator + n;
  }
  return { ok: true, passphrase: text, entropyBits: entropyBitsForPassphrase(opts) };
}

export function generatePassphrase(opts: PassphraseOptions, rng: Rng = cryptoRng): string {
  const res = generatePassphraseChecked(opts, rng);
  if (!res.ok) throw new Error(res.error);
  return res.passphrase;
}

/* ------------------------------------------------------------------ */
/* PIN                                                                 */
/* ------------------------------------------------------------------ */

export interface PinOptions {
  length: number;
  noRepeat: boolean;
}

export function entropyBitsForPin(opts: PinOptions): number {
  const length = Math.max(0, Math.min(Math.trunc(opts.length), 10));
  if (opts.noRepeat) {
    let bits = 0;
    for (let i = 0; i < length; i++) bits += Math.log2(10 - i);
    return bits;
  }
  return Math.max(0, Math.trunc(opts.length)) * Math.log2(10);
}

export type PinResult = { ok: true; pin: string; entropyBits: number } | { ok: false; error: string };

export function generatePinChecked(opts: PinOptions, rng: Rng = cryptoRng): PinResult {
  const length = Math.trunc(opts.length);
  if (!Number.isFinite(length) || length < PIN_LENGTH_MIN || length > PIN_LENGTH_MAX) {
    return { ok: false, error: `A PIN must be between ${PIN_LENGTH_MIN} and ${PIN_LENGTH_MAX} digits.` };
  }
  if (opts.noRepeat && length > 10) {
    return { ok: false, error: 'A PIN with no repeated digits can be at most 10 digits long.' };
  }
  let pool = Array.from(NUMBER_CHARS);
  const out: string[] = [];
  if (opts.noRepeat) {
    for (let i = 0; i < length; i++) {
      const idx = rng(pool.length);
      out.push(pool[idx]);
      pool.splice(idx, 1);
    }
  } else {
    for (let i = 0; i < length; i++) out.push(pool[rng(pool.length)]);
  }
  return { ok: true, pin: out.join(''), entropyBits: entropyBitsForPin(opts) };
}

export function generatePin(opts: PinOptions, rng: Rng = cryptoRng): string {
  const res = generatePinChecked(opts, rng);
  if (!res.ok) throw new Error(res.error);
  return res.pin;
}

/* ------------------------------------------------------------------ */
/* Strength, crack time                                                */
/* ------------------------------------------------------------------ */

export interface StrengthInfo {
  bits: number;
  label: string;
  level: 0 | 1 | 2 | 3 | 4;
}

export function strengthFromBits(bits: number): StrengthInfo {
  const b = Math.max(0, bits);
  if (b < 40) return { bits: b, label: 'Very weak', level: 0 };
  if (b < 60) return { bits: b, label: 'Fair', level: 1 };
  if (b < 80) return { bits: b, label: 'Good', level: 2 };
  if (b < 100) return { bits: b, label: 'Strong', level: 3 };
  return { bits: b, label: 'Very strong', level: 4 };
}

export interface CrackScenario {
  id: 'online' | 'slow' | 'fast';
  label: string;
  rateLabel: string;
  rate: number;
}

export const CRACK_SCENARIOS: CrackScenario[] = [
  { id: 'online', label: 'Online attack', rateLabel: '100 guesses/sec', rate: 100 },
  { id: 'slow', label: 'Offline, slow hash (bcrypt / Argon2)', rateLabel: '10,000 guesses/sec', rate: 10_000 },
  { id: 'fast', label: 'Offline, fast hash (GPU)', rateLabel: '100 billion guesses/sec', rate: 100_000_000_000 },
];

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'longer than the age of the universe';
  if (seconds <= 0) return 'instantly';
  if (seconds < 1) return 'under 1 second';
  if (seconds < 60) return plural(Math.round(seconds), 'second');
  if (seconds < 3600) return plural(Math.max(1, Math.round(seconds / 60)), 'minute');
  if (seconds < 86400) {
    const hours = seconds / 3600;
    if (hours < 10) {
      const rounded = Number(hours.toFixed(1));
      return plural(rounded, 'hour');
    }
    return plural(Math.round(hours), 'hour');
  }
  if (seconds < 31_557_600) return plural(Math.max(1, Math.round(seconds / 86400)), 'day');
  const years = seconds / 31_557_600;
  // Older than the universe (~13.8 billion years) — no point printing 196 million trillion.
  if (years > 13_800_000_000) return 'longer than the age of the universe';
  if (years < 1_000) return plural(Math.max(1, Math.round(years)), 'year');
  if (years < 1_000_000) {
    const v = years / 1_000;
    return `${v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)} thousand years`;
  }
  if (years < 1_000_000_000) return `${(years / 1_000_000).toFixed(1)} million years`;
  return `${(years / 1_000_000_000).toFixed(1)} billion years`;
}

/** Average time to guess a password with `bits` of entropy at a given guess rate. */
export function crackTimeForBits(bits: number, guessesPerSecond: number): string {
  if (!Number.isFinite(bits) || bits <= 0) return 'instantly';
  const guesses = Math.pow(2, Math.min(bits - 1, 1000));
  if (!Number.isFinite(guesses)) return 'longer than the age of the universe';
  return formatDuration(guesses / guessesPerSecond);
}

export interface CrackTimeRow extends CrackScenario {
  time: string;
}

export function crackTimes(bits: number): CrackTimeRow[] {
  return CRACK_SCENARIOS.map((s) => ({ ...s, time: crackTimeForBits(bits, s.rate) }));
}

/** Convenience: estimate bits for a generated password string (random ASCII pool heuristic). */
export function estimatePasswordBits(password: string): number {
  if (!password) return 0;
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 22;
  return Math.max(0, pool) === 0 ? 0 : password.length * Math.log2(pool);
}

/** Small helper: human list of the selected groups for the breakdown panel. */
export function poolBreakdown(opts: RandomPasswordOptions): { label: string; count: number }[] {
  return passwordGroups(opts).map((g) => ({ label: g.label, count: Array.from(g.chars).length }));
}
