// MathCal game logic: a direct port of the iOS app's Core folder
// (DailyPuzzle, Expression, Equation, GameMode, Solver, SolveTimer).
// It has no DOM code, so the solver worker and the tests can load it too.

// MARK: - Date slots and the daily puzzle

export const SLOTS = [0, 1, 2]; // day, month, year
export const SLOT_NAMES = ['Day', 'Month', 'Year'];

export const MODES = {
  standard: {
    id: 'standard', title: 'Standard',
    operators: ['+', '−', '×', '÷'],
    functions: ['sqrt', 'round', 'int'],
    maxUsesPerOperation: 3,
    wholeDivisionOnly: false,
  },
  junior: {
    id: 'junior', title: 'Junior',
    operators: ['+', '−', '×', '÷'],
    functions: [],
    maxUsesPerOperation: null,
    wholeDivisionOnly: true,
  },
};

export const FN_SYMBOL = { sqrt: '√', round: 'round', int: 'int' };

/** Local midnight of a date. */
export function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Storage key, e.g. "2026-11-14". */
export function dateKey(d) {
  const p = (n, w) => String(n).padStart(w, '0');
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1, 2)}-${p(d.getDate(), 2)}`;
}

export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function sameDay(a, b) {
  return dateKey(a) === dateKey(b);
}

export class DailyPuzzle {
  constructor(date, modeId = 'standard') {
    this.date = startOfDay(date);
    this.mode = MODES[modeId];
    this.numbers = [this.date.getDate(), this.date.getMonth() + 1, this.date.getFullYear() % 100];
    this.key = dateKey(this.date);
  }
  value(slot) { return this.numbers[slot]; }
  label(slot) { return String(this.numbers[slot]); }
}

// MARK: - Scoring

export const PERFECT = 30;
export const MAX_TRIES = 3;

export function pointsForMaxUses(maxUses) {
  if (maxUses <= 1) return 30;
  if (maxUses === 2) return 20;
  return 10;
}

// MARK: - Tokens
// { t: 'num', slot, v } | { t: 'op', o } | { t: 'fn', f } | { t: 'open' } | { t: 'close' }

export const num = (slot, v) => ({ t: 'num', slot, v });
export const op = (o) => ({ t: 'op', o });
export const fn = (f) => ({ t: 'fn', f });
export const OPEN = { t: 'open' };
export const CLOSE = { t: 'close' };

export function tokenId(tok) {
  switch (tok.t) {
    case 'num': return `n${tok.slot}:${tok.v}`;
    case 'op': return `o${tok.o}`;
    case 'fn': return `f${tok.f}`;
    default: return tok.t;
  }
}

const opensGroup = (tok) => tok.t === 'open' || tok.t === 'fn';
/** True when the next token must start a new operand (number, bracket, function). */
export const expectsOperandAfter = (tok) => tok.t === 'op' || tok.t === 'open' || tok.t === 'fn';
const isOperation = (tok) => tok.t === 'op' || tok.t === 'fn';

function tokenDisplay(tok) {
  switch (tok.t) {
    case 'num': return String(tok.v);
    case 'op': return ` ${tok.o} `;
    case 'fn': return `${FN_SYMBOL[tok.f]}(`;
    case 'open': return '(';
    case 'close': return ')';
  }
}

export function modeAllows(mode, tok) {
  if (tok.t === 'op') return mode.operators.includes(tok.o);
  if (tok.t === 'fn') return mode.functions.includes(tok.f);
  return true;
}

// MARK: - Errors

export const ERRORS = {
  empty: 'Build the left-hand side using the keypad.',
  incomplete: "The left-hand side isn't finished yet.",
  unbalancedParentheses: "Check your brackets — they don't match.",
  unexpectedToken: "That expression can't be read. Try rearranging it.",
  divisionByZero: "You can't divide by zero.",
  negativeSquareRoot: "You can't take the square root of a negative number.",
  noNumbers: 'Use the date numbers on the left-hand side.',
  needsBothNumbers: 'Use both numbers on the left-hand side.',
  usesRightHandSide: "The right-hand-side number can't also appear on the left.",
  operationReused: 'Each operation can be used at most three times.',
  operationNotInJunior: "√, round and int aren't part of the Junior version.",
  divisionNotWhole: 'In Junior, ÷ must give a whole number, like 12 ÷ 3.',
};

export class ExpressionError extends Error {
  constructor(code) {
    super(ERRORS[code]);
    this.code = code;
  }
}

// MARK: - Math rules

export const TOLERANCE = 1e-9;

/** Rounds halves away from zero, like Swift's default rounding. */
const roundAway = (v) => Math.sign(v) * Math.round(Math.abs(v));

/** Removes floating-point noise such as 2.9999999999 -> 3. */
export function snapped(v) {
  const r = roundAway(v);
  return Math.abs(v - r) < TOLERANCE ? r : v;
}
export const mathRound = (v) => roundAway(snapped(v));
export const mathInt = (v) => Math.trunc(snapped(v));
export const isWhole = (v) => snapped(v) === roundAway(snapped(v));
export const approxEqual = (a, b) => Math.abs(a - b) < TOLERANCE;

export function formatNumber(v) {
  const s = snapped(v);
  if (s === roundAway(s) && Math.abs(s) < 1e15) return String(s === 0 ? 0 : s);
  return s.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

// MARK: - Parser (recursive descent, standard precedence)
//  expression := term (('+' | '−') term)*
//  term       := factor (('×' | '÷') factor)*
//  factor     := '−' factor | primary
//  primary    := number | '(' expression ')' | function expression ')'

export function parse(tokens) {
  if (tokens.length === 0) throw new ExpressionError('empty');
  let i = 0;
  const current = () => tokens[i];

  function expression() {
    let node = term();
    while (current()?.t === 'op' && (current().o === '+' || current().o === '−')) {
      const o = current().o; i++;
      node = { k: 'bin', o, l: node, r: term() };
    }
    return node;
  }
  function term() {
    let node = factor();
    while (current()?.t === 'op' && (current().o === '×' || current().o === '÷')) {
      const o = current().o; i++;
      node = { k: 'bin', o, l: node, r: factor() };
    }
    return node;
  }
  function factor() {
    if (current()?.t === 'op' && current().o === '−') {
      i++;
      return { k: 'neg', x: factor() };
    }
    return primary();
  }
  function primary() {
    const tok = current();
    if (!tok) throw new ExpressionError('incomplete');
    i++;
    switch (tok.t) {
      case 'num': return { k: 'num', v: tok.v };
      case 'open': { const inner = expression(); expectClose(); return inner; }
      case 'fn': { const inner = expression(); expectClose(); return { k: 'fn', f: tok.f, x: inner }; }
      default: throw new ExpressionError('unexpectedToken');
    }
  }
  function expectClose() {
    const tok = current();
    if (!tok) throw new ExpressionError('unbalancedParentheses');
    if (tok.t !== 'close') throw new ExpressionError('unexpectedToken');
    i++;
  }

  const node = expression();
  if (i < tokens.length) {
    throw new ExpressionError(tokens[i].t === 'close' ? 'unbalancedParentheses' : 'unexpectedToken');
  }
  return node;
}

/** With `wholeDivisionOnly` (Junior), a ÷ whose answer isn't a whole number is an error. */
export function evaluate(node, wholeDivisionOnly = false) {
  switch (node.k) {
    case 'num': return node.v;
    case 'neg': return -evaluate(node.x, wholeDivisionOnly);
    case 'bin': {
      const a = evaluate(node.l, wholeDivisionOnly);
      const b = evaluate(node.r, wholeDivisionOnly);
      switch (node.o) {
        case '+': return a + b;
        case '−': return a - b;
        case '×': return a * b;
        case '÷':
          if (!(Math.abs(b) > TOLERANCE)) throw new ExpressionError('divisionByZero');
          if (wholeDivisionOnly && !isWhole(a / b)) throw new ExpressionError('divisionNotWhole');
          return a / b;
      }
      break;
    }
    case 'fn': {
      const v = evaluate(node.x, wholeDivisionOnly);
      switch (node.f) {
        case 'sqrt':
          if (!(v >= -TOLERANCE)) throw new ExpressionError('negativeSquareRoot');
          return Math.sqrt(Math.max(0, v));
        case 'round': return mathRound(v);
        case 'int': return mathInt(v);
      }
    }
  }
  throw new ExpressionError('unexpectedToken');
}

// MARK: - Keypad input rules & formatting

/** How many brackets are still open. */
export function openDepth(tokens) {
  let depth = 0;
  for (const t of tokens) depth += opensGroup(t) ? 1 : t.t === 'close' ? -1 : 0;
  return depth;
}

function usesOf(tok, tokens) {
  const id = tokenId(tok);
  return tokens.filter((t) => tokenId(t) === id).length;
}

/** True if any operation appears more often than this version allows. */
export function overusesOperation(tokens, mode = MODES.standard) {
  const limit = mode.maxUsesPerOperation;
  if (limit == null) return false;
  const counts = new Map();
  for (const t of tokens) {
    if (!isOperation(t)) continue;
    const id = tokenId(t);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const c of counts.values()) if (c > limit) return true;
  return false;
}

/** Whether `tok` may directly follow `prev` (null = the start), ignoring bracket counts. */
export function follows(prev, tok) {
  const expectsOperand = prev ? expectsOperandAfter(prev) : true;
  switch (tok.t) {
    case 'num': case 'open': case 'fn':
      return expectsOperand;
    case 'op':
      if (!expectsOperand) return true;
      // Only a leading minus is allowed where an operand is expected, and not right after another operator.
      return tok.o === '−' && prev?.t !== 'op';
    case 'close':
      return !expectsOperand;
  }
  return false;
}

const depthChange = (t) => (opensGroup(t) ? 1 : t.t === 'close' ? -1 : 0);

/** Whether pressing `tok` with the cursor at `index` keeps the expression well-formed on both sides. */
export function canInsert(tok, tokens, index, mode = MODES.standard) {
  if (!modeAllows(mode, tok)) return false;
  const limit = mode.maxUsesPerOperation;
  if (isOperation(tok) && limit != null && usesOf(tok, tokens) >= limit) return false;
  const before = index > 0 ? tokens[index - 1] : null;
  const after = index < tokens.length ? tokens[index] : null;
  if (!follows(before, tok)) return false;
  if (after && !follows(tok, after)) return false;
  if (tok.t === 'close') {
    // There must be a bracket to close, and the brackets after it must still match.
    let depth = openDepth(tokens.slice(0, index)) - 1;
    if (depth < 0) return false;
    for (const t of tokens.slice(index)) {
      depth += depthChange(t);
      if (depth < 0) return false;
    }
  }
  return true;
}

/** Whether pressing `tok` next (at the end) would keep the expression well-formed. */
export function canAppend(tok, tokens, mode = MODES.standard) {
  return canInsert(tok, tokens, tokens.length, mode);
}

/** True when every piece may follow the one before it and no bracket closes too early. */
export function isWellFormed(tokens) {
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (!follows(i > 0 ? tokens[i - 1] : null, tokens[i])) return false;
    depth += depthChange(tokens[i]);
    if (depth < 0) return false;
  }
  return true;
}

/** Deletes the piece before the cursor (and the bracket that closes it, if it opened one). */
export function deleteBefore(tokens, cursor) {
  if (cursor <= 0) return { tokens, cursor };
  const removed = tokens[cursor - 1];
  const result = tokens.slice(0, cursor - 1).concat(tokens.slice(cursor));
  if (opensGroup(removed)) {
    let depth = 0;
    for (let i = cursor - 1; i < result.length; i++) {
      depth += depthChange(result[i]);
      if (depth < 0) { result.splice(i, 1); break; }
    }
  }
  return { tokens: result, cursor: cursor - 1 };
}

/** How each piece is shown on its own: an operator gets no spaces when it is a leading minus. */
export function pieceText(tokens, i) {
  const tok = tokens[i];
  if (tok.t === 'op') return tok.o;
  return tokenDisplay(tok);
}

/** True for a binary operator (shown with space around it). */
export function isBinaryOperator(tokens, i) {
  return tokens[i].t === 'op' && i > 0 && !expectsOperandAfter(tokens[i - 1]);
}

/** Closes any brackets left open, so "√(16" can be checked as "√(16)". */
export function autoClosed(tokens) {
  const last = tokens[tokens.length - 1];
  if (!last || expectsOperandAfter(last)) return tokens;
  return tokens.concat(Array(Math.max(0, openDepth(tokens))).fill(CLOSE));
}

export function formatTokens(tokens) {
  let out = '';
  let previous = null;
  for (const tok of tokens) {
    if (tok.t === 'op' && (previous ? expectsOperandAfter(previous) : true)) {
      out += tok.o; // unary minus: no spaces
    } else {
      out += tokenDisplay(tok);
    }
    previous = tok;
  }
  return out;
}

// MARK: - Equation

/** A player's attempt: a chosen right-hand side plus the left-hand-side tokens. */
export class Equation {
  constructor(puzzle, rhs, lhs) {
    this.puzzle = puzzle;
    this.rhs = rhs;
    this.lhs = lhs;
    this.leftSlots = SLOTS.filter((s) => s !== rhs);
    this.usage = [0, 0, 0];
    for (const t of lhs) if (t.t === 'num') this.usage[t.slot]++;
    this.maxUses = Math.max(...this.usage);
  }
  get rhsValue() { return this.puzzle.value(this.rhs); }
  /** True once both left-hand-side numbers appear at least once. */
  get usesBothNumbers() { return this.leftSlots.every((s) => this.usage[s] > 0); }
  /** Points this equation would earn if it is correct (null until both numbers are used). */
  get potentialPoints() { return this.usesBothNumbers ? pointsForMaxUses(this.maxUses) : null; }
  get completedLHS() { return autoClosed(this.lhs); }
  get text() { return `${formatTokens(this.completedLHS)} = ${this.puzzle.label(this.rhs)}`; }

  evaluateLHS() {
    const mode = this.puzzle.mode;
    if (this.lhs.length === 0) throw new ExpressionError('empty');
    if (this.usage[this.rhs] > 0) throw new ExpressionError('usesRightHandSide');
    if (!this.lhs.every((t) => modeAllows(mode, t))) throw new ExpressionError('operationNotInJunior');
    if (overusesOperation(this.lhs, mode)) throw new ExpressionError('operationReused');
    if (this.maxUses <= 0) throw new ExpressionError('noNumbers');
    const value = evaluate(parse(this.completedLHS), mode.wholeDivisionOnly);
    // Checked last, so a typing mistake is reported before a missing number.
    if (!this.usesBothNumbers) throw new ExpressionError('needsBothNumbers');
    return value;
  }

  /** { kind: 'correct', points } | { kind: 'incorrect', value } | { kind: 'invalid', code } */
  check() {
    try {
      const value = this.evaluateLHS();
      if (approxEqual(value, this.rhsValue)) return { kind: 'correct', points: pointsForMaxUses(this.maxUses) };
      return { kind: 'incorrect', value };
    } catch (e) {
      return { kind: 'invalid', code: e instanceof ExpressionError ? e.code : 'unexpectedToken' };
    }
  }
}

// MARK: - Solve timer (pauses while the page is hidden)

export class SolveTimer {
  constructor() { this.accumulated = 0; this.runningSince = null; }
  get isRunning() { return this.runningSince != null; }
  start(now = performance.now()) { if (this.runningSince == null) this.runningSince = now; }
  pause(now = performance.now()) {
    if (this.runningSince == null) return;
    this.accumulated += (now - this.runningSince) / 1000;
    this.runningSince = null;
  }
  reset(running, now = performance.now()) {
    this.accumulated = 0;
    this.runningSince = running ? now : null;
  }
  elapsed(now = performance.now()) {
    return this.accumulated + (this.runningSince != null ? (now - this.runningSince) / 1000 : 0);
  }
  static format(seconds) { return Math.max(0, seconds).toFixed(2); }
}

// MARK: - Solver
//
// Finds the highest-scoring equation for a day. Expressions are built bottom-up from the two
// left-hand-side numbers, and an answer must use both. In Standard each operation may be used at
// most three times and the search stops at five numbers; Junior searches six. Duplicate values are
// dropped as it goes, and every answer is re-checked with the game's own rules.

/** Fewer numbers and operations first, then the shorter text, then alphabetical. */
function isSimpler(a, b) {
  if (a.size !== b.size) return a.size < b.size;
  if (a.solution.text.length !== b.solution.text.length) return a.solution.text.length < b.solution.text.length;
  return a.solution.text < b.solution.text;
}

/** The best answer across all three right-hand-side choices, or null. */
export function solveBest(puzzle) {
  let best = null;
  for (const rhs of SLOTS) {
    const found = new Search(puzzle, rhs).best();
    if (!found) continue;
    if (!best || found.solution.points > best.solution.points
        || (found.solution.points === best.solution.points && isSimpler(found, best))) {
      best = found;
    }
  }
  return best ? best.solution : null;
}

/** An answer for this right-hand side whose most-used number appears exactly `maxUses` times (3+ when 3). */
export function solve(puzzle, rhs, maxUses) {
  const range = maxUses >= 3 ? [3, Infinity] : [maxUses, maxUses];
  return new Search(puzzle, rhs).shortest(range)?.solution ?? null;
}

// Operation counts packed three bits per operation: + − × ÷ in fields 0–3, √ round int in 4–6.
const FIELD_COUNT = 7;
let LOW = 0;
for (let f = 0; f < FIELD_COUNT; f++) LOW |= 1 << (3 * f);
const HIGH = LOW << 2;
const fieldUnit = (f) => 1 << (3 * f);
// A field (at most 7 here) is over 3 exactly when its bit 2 is set.
const fits = (ops) => (ops & HIGH) === 0;
function opTotal(ops) {
  let t = 0;
  for (let f = 0; f < FIELD_COUNT; f++) t += (ops >> (3 * f)) & 7;
  return t;
}
const OP_UNIT = { '+': fieldUnit(0), '−': fieldUnit(1), '×': fieldUnit(2), '÷': fieldUnit(3) };
const FN_UNIT = { sqrt: fieldUnit(4), round: fieldUnit(5), int: fieldUnit(6) };

function makeKey(a, b, ops) {
  return { a, b, ops, id: `${a},${b},${ops}`, maxUses: Math.max(a, b), size: a + b + opTotal(ops) };
}
const keyOrder = (x, y) => x.a - y.a || x.b - y.b || x.ops - y.ops;

function nodeTokens(node) {
  switch (node.k) {
    case 'leaf': return [num(node.slot, node.v)];
    case 'fn': return [fn(node.f), ...nodeTokens(node.x), CLOSE];
    case 'bin': return [...operandTokens(node.l), op(node.o), ...operandTokens(node.r)];
  }
}
/** Binary operands are always bracketed, so precedence never changes the meaning. */
function operandTokens(node) {
  return node.k === 'bin' ? [OPEN, ...nodeTokens(node), CLOSE] : nodeTokens(node);
}

const POOL_LIMIT = 20000;
const MAGNITUDE_LIMIT = 1e6;
const valueKey = (v) => roundAway(snapped(v) * 1e6);

/** Groups (Map id -> { key, pool: Map valueKey -> item }) as a fixed-order list of { key, items }. */
function orderedGroups(groups) {
  const list = [...groups.values()].map(({ key, pool }) => ({
    key,
    items: [...pool.keys()].sort((p, q) => p - q).map((k) => pool.get(k)),
  }));
  return list.sort((x, y) => keyOrder(x.key, y.key));
}

class Search {
  constructor(puzzle, rhs) {
    this.puzzle = puzzle;
    this.rhs = rhs;
    this.target = puzzle.value(rhs);
    const counts = puzzle.mode.maxUsesPerOperation != null;
    this.maxNumbers = counts ? 5 : 6;
    this.countsOperations = counts;
    const others = SLOTS.filter((s) => s !== rhs);
    this.first = others[0];
    this.second = others[1];
    this.layers = [];
    this.orderedLayers = [];
  }

  opUnit(o) { return this.countsOperations ? OP_UNIT[o] : 0; }
  fnUnit(f) { return this.countsOperations ? FN_UNIT[f] : 0; }

  best() {
    for (let uses = 1; uses <= this.maxNumbers; uses++) {
      const found = this.shortest([uses, uses]);
      if (found) return found;
    }
    return null;
  }

  shortest([lo, hi]) {
    const targetKey = valueKey(this.target);
    let best = null;
    const top = Math.min(this.maxNumbers, hi >= this.maxNumbers ? this.maxNumbers : 2 * hi);
    for (let n = 1; n <= top; n++) {
      for (const { key, pool } of this.layer(n).values()) {
        if (!(key.a > 0 && key.b > 0 && key.maxUses >= lo && key.maxUses <= hi)) continue;
        if (best && key.size > best.size) continue;
        const item = pool.get(targetKey);
        if (!item || !approxEqual(item.value, this.target)) continue;
        const solution = this.verified(item.node);
        if (!solution) continue;
        const candidate = { solution, size: key.size };
        if (!best || isSimpler(candidate, best)) best = candidate;
      }
    }
    return best;
  }

  verified(node) {
    const equation = new Equation(this.puzzle, this.rhs, nodeTokens(node));
    const result = equation.check();
    if (result.kind !== 'correct') return null;
    return { rhs: this.rhs, lhs: equation.lhs, points: result.points, text: equation.text };
  }

  layer(n) {
    while (this.layers.length <= n) {
      const built = this.build(this.layers.length);
      this.layers.push(built);
      this.orderedLayers.push(orderedGroups(built));
    }
    return this.layers[n];
  }

  orderedLayer(n) {
    this.layer(n);
    return this.orderedLayers[n];
  }

  build(n) {
    const pools = new Map();
    const add = (value, node, key) => {
      if (!Number.isFinite(value) || Math.abs(value) > MAGNITUDE_LIMIT) return;
      const vk = valueKey(value);
      let group = pools.get(key.id);
      if (!group) { group = { key, pool: new Map() }; pools.set(key.id, group); }
      if (!group.pool.has(vk) && group.pool.size < POOL_LIMIT) group.pool.set(vk, { value, node });
    };
    const mode = this.puzzle.mode;

    if (n === 0) return pools;
    if (n === 1) {
      for (const [slot, key] of [[this.first, makeKey(1, 0, 0)], [this.second, makeKey(0, 1, 0)]]) {
        const v = this.puzzle.value(slot);
        add(v, { k: 'leaf', slot, v }, key);
      }
    } else {
      for (let i = 1; i < n; i++) {
        const left = this.orderedLayer(i), right = this.orderedLayer(n - i);
        for (const { key: lk, items: lItems } of left) {
          for (const { key: rk, items: rItems } of right) {
            const used = lk.ops + rk.ops;
            if (!fits(used)) continue;
            for (const o of mode.operators) {
              const ops = used + this.opUnit(o);
              if (!fits(ops)) continue;
              const key = makeKey(lk.a + rk.a, lk.b + rk.b, ops);
              for (const x of lItems) {
                for (const y of rItems) {
                  let v;
                  switch (o) {
                    case '+': v = x.value + y.value; break;
                    case '−': v = x.value - y.value; break;
                    case '×': v = x.value * y.value; break;
                    case '÷':
                      if (!(Math.abs(y.value) > TOLERANCE)) continue;
                      v = x.value / y.value;
                      if (mode.wholeDivisionOnly && !isWhole(v)) continue;
                      break;
                  }
                  add(v, { k: 'bin', o, l: x.node, r: y.node }, key);
                }
              }
            }
          }
        }
      }
    }

    // Add √ / int / round variants (each at most three times in Standard) that change the value.
    let frontier = orderedGroups(pools);
    while (frontier.length > 0) {
      const next = new Map();
      for (const { key, items } of frontier) {
        for (const f of mode.functions) {
          const ops = key.ops + this.fnUnit(f);
          if (!fits(ops)) continue;
          const newKey = makeKey(key.a, key.b, ops);
          let group = next.get(newKey.id);
          for (const item of items) {
            const value = applyFunction(f, item.value);
            if (value == null) continue;
            if (!group) { group = { key: newKey, list: [] }; next.set(newKey.id, group); }
            group.list.push({ value, node: { k: 'fn', f, x: item.node } });
          }
        }
      }
      frontier = [...next.values()]
        .map(({ key, list }) => ({ key, items: list }))
        .sort((x, y) => keyOrder(x.key, y.key));
      for (const { key, items } of frontier) for (const it of items) add(it.value, it.node, key);
    }
    return pools;
  }
}

function applyFunction(f, v) {
  switch (f) {
    case 'sqrt': {
      if (!(v >= 0)) return null;
      const r = Math.sqrt(v);
      return approxEqual(r, v) ? null : r;
    }
    case 'round': return isWhole(v) ? null : mathRound(v);
    case 'int': return isWhole(v) ? null : mathInt(v);
  }
  return null;
}

/** Right-hand sides that have a 30-point answer (for the hint). */
export function perfectRightSides(puzzle) {
  return SLOTS.filter((rhs) => solve(puzzle, rhs, 1) != null);
}
