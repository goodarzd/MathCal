// The iPhone app's unit tests, ported to the web version's logic.
// Run with macOS's built-in JavaScript engine (from the web folder):
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/logic.test.js
// or open tests/index.html in a browser.

// A small in-memory localStorage, so the store tests work outside a browser.
if (typeof globalThis.localStorage === 'undefined') {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
}

const L = await import('../js/logic.js');
const S = await import('../js/store.js');
const { DailyPuzzle, Equation, num, op, fn, OPEN, CLOSE, canAppend, overusesOperation, parse, evaluate, solveBest, solve, SolveTimer, MODES, pointsForMaxUses, addDays } = L;
const { ScoreStore, currentRank, nextRank, settings } = S;

const log = typeof print === 'function' ? print : console.log;
let passed = 0, failed = 0;
const failures = [];
function eq(actual, expected, label) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label ?? ''} expected ${e}, got ${a}`);
}
const ok = (v, label) => { if (!v) throw new Error(`${label ?? ''} expected true`); };
const no = (v, label) => { if (v) throw new Error(`${label ?? ''} expected false`); };
function test(name, body) {
  try { localStorage.clear(); body(); passed++; } catch (e) { failed++; failures.push(`✗ ${name}: ${e.message}`); }
}

const day = 0, month = 1, year = 2;
const puzzle = (y, m, d, mode = 'standard') => new DailyPuzzle(new Date(y, m - 1, d), mode);
const example = puzzle(2025, 4, 16);
const d16 = num(day, 16), y25 = num(year, 25);
const correct = (points) => ({ kind: 'correct', points });
const invalid = (code) => ({ kind: 'invalid', code });
const check = (p, rhs, lhs) => new Equation(p, rhs, lhs).check();

test('date numbers have no leading zero', () => {
  eq(example.numbers, [16, 4, 25]);
  eq(example.label(month), '4');
  eq(puzzle(2005, 1, 2).label(year), '5');
});

test('scoring tiers', () => {
  eq([1, 2, 3, 7].map(pointsForMaxUses), [30, 20, 10, 10]);
});

test('first page examples', () => {
  const p = puzzle(2020, 4, 16);
  const sixteen = num(day, 16), four = num(month, 4);
  eq(check(p, year, [sixteen, op('+'), four]), correct(30));
  eq(check(p, year, [fn('sqrt'), sixteen, CLOSE, op('×'), four, op('+'), four]), correct(20));
  eq(check(p, year, [sixteen, op('+'), four, op('×'), four, op('÷'), four]), correct(10));
});

test('both numbers must be used', () => {
  const p = puzzle(2026, 11, 26);
  const d = num(day, 26), m = num(month, 11);
  eq(check(p, year, [d]), invalid('needsBothNumbers'));
  eq(check(p, year, [d, op('×'), d, op('÷'), d]), invalid('needsBothNumbers'));
  no(new Equation(p, year, [d]).usesBothNumbers);
  eq(new Equation(p, year, [d]).potentialPoints, null);
  eq(check(p, year, [OPEN, d, op('−'), m, CLOSE, op('+'), m]), correct(20));
  const best = solveBest(p);
  const usage = new Equation(p, best.rhs, best.lhs).usage;
  eq(usage.filter((u) => u > 0).length, 2, best.text);
});

test('operator precedence', () => {
  eq(check(example, month, [d16, op('+'), y25, op('×'), d16]), { kind: 'incorrect', value: 416 });
});

test('round and int', () => {
  const five = num(day, 5), two = num(day, 2), fifteen = num(day, 15);
  eq(evaluate(parse([fn('round'), five, op('÷'), two, CLOSE])), 3);
  eq(evaluate(parse([fn('int'), fifteen, op('÷'), two, CLOSE])), 7);
});

test('invalid equations', () => {
  eq(check(example, month, []), invalid('empty'));
  eq(check(example, month, [d16, op('+')]), invalid('incomplete'));
  eq(check(example, month, [num(month, 4)]), invalid('usesRightHandSide'));
  eq(check(example, month, [d16, op('÷'), OPEN, y25, op('−'), y25, CLOSE]), invalid('divisionByZero'));
  eq(check(example, month, [fn('sqrt'), op('−'), d16]), invalid('negativeSquareRoot'));
});

test('open brackets are auto-closed', () => {
  eq(new Equation(example, month, [fn('sqrt'), d16]).text, '√(16) = 4');
});

test('keypad rules', () => {
  no(canAppend(d16, [y25]), 'two numbers adjacent');
  no(canAppend(CLOSE, [d16]), 'unmatched close');
  ok(canAppend(CLOSE, [OPEN, d16]));
  ok(canAppend(op('−'), []), 'leading minus');
  no(canAppend(op('×'), []));
});

test('editing in the middle', () => {
  const { canInsert, isWellFormed, deleteBefore } = L;
  const t = [d16, op('+'), y25]; // 16 + 25
  ok(canInsert(OPEN, t, 0), '( at the start');
  ok(canInsert(op('−'), t, 0), 'leading minus');
  no(canInsert(op('×'), t, 1), 'two operators in a row');
  no(canInsert(d16, t, 1), 'two numbers in a row');
  ok(canInsert(fn('sqrt'), t, 2), '√( before 25');
  no(canInsert(CLOSE, t, 3), 'nothing to close');
  const b = [OPEN, d16, op('+'), y25, CLOSE]; // (16 + 25)
  no(canInsert(CLOSE, b, 2), "a ) here would leave the last ) unmatched");
  ok(canInsert(CLOSE, [OPEN, OPEN, d16, op('+'), y25, CLOSE], 3), 'closes the inner bracket');
  ok(isWellFormed(b));
  no(isWellFormed([op('+'), y25]), 'leading +');
  no(isWellFormed([d16, CLOSE]), 'stray )');
  // Deleting 16 from "16 + 25" leaves "+ 25", which isn't ready to check.
  eq(deleteBefore(t, 1), { tokens: [op('+'), y25], cursor: 0 });
  // Deleting √( also removes the bracket that closed it.
  eq(deleteBefore([fn('sqrt'), d16, CLOSE, op('+'), y25], 1).tokens, [d16, op('+'), y25]);
  eq(deleteBefore([OPEN, OPEN, d16, CLOSE, op('+'), y25, CLOSE], 2).tokens, [OPEN, d16, op('+'), y25, CLOSE]);
  eq(deleteBefore(t, 0), { tokens: t, cursor: 0 }, 'nothing before the cursor');
});

test('each operation at most three times', () => {
  const plusTwice = [d16, op('+'), y25, op('+'), d16];
  ok(canAppend(op('+'), plusTwice), '+ may be used a third time');
  const plusThrice = [...plusTwice, op('+'), y25];
  no(canAppend(op('+'), plusThrice));
  ok(canAppend(op('×'), plusThrice));
  ok(canAppend(fn('sqrt'), [fn('sqrt'), fn('sqrt')]));
  no(canAppend(fn('sqrt'), [fn('sqrt'), fn('sqrt'), fn('sqrt')]));
  no(canAppend(op('−'), [op('−'), d16, op('−'), y25, op('−'), d16, op('+')]), 'leading minus counts');
  ok(canAppend(OPEN, [OPEN, OPEN, OPEN]), 'brackets are free');
  eq(check(example, month, [d16, op('+'), d16, op('+'), d16, op('+'), d16, op('+'), y25]), invalid('operationReused'));
});

test('solver uses each operation at most three times', () => {
  for (const [y, m, d] of [[2026, 11, 13], [2025, 12, 31], [2026, 9, 30], [2026, 11, 16], [2026, 11, 12]]) {
    const s = solveBest(puzzle(y, m, d));
    ok(s, `answer for ${y}-${m}-${d}`);
    no(overusesOperation(s.lhs), s.text);
  }
  eq(solveBest(puzzle(2026, 11, 14)).points, 30);
  eq(solveBest(puzzle(2026, 11, 12)).points, 30); // 20 when each operation was limited to two uses
});

test('solver finds perfect answer', () => {
  const s = solve(puzzle(2020, 4, 16), year, 1);
  eq(s.text, '4 + 16 = 20');
  eq(s.points, 30);
});

test('best answer is valid and top scoring', () => {
  for (const [y, m, d, points] of [[2026, 11, 15, 30], [2025, 4, 16, 30], [2026, 11, 11, 30], [2020, 1, 1, 30]]) {
    const p = puzzle(y, m, d);
    const s = solveBest(p);
    eq(check(p, s.rhs, s.lhs), correct(s.points), p.key);
    eq(s.points, points, p.key);
  }
});

test('solver falls back to lower scores', () => {
  const p = puzzle(2026, 11, 14);
  eq(solve(p, year, 2).points, 20);
  eq(solve(p, year, 3).points, 10);
});

test('turn ends after three wrong tries', () => {
  const store = new ScoreStore();
  eq(store.triesLeft(example), 3);
  eq(store.recordFailure(example), 2);
  eq(store.recordFailure(example), 1);
  no(store.isTurnOver(example));
  eq(store.recordFailure(example), 0);
  ok(store.isTurnOver(example));
  eq(store.recordFailure(example), 0, 'extra failures ignored');
  eq(store.failures(example), 3);
  no(store.isTurnOver(puzzle(2025, 4, 17)), 'other days unaffected');
});

test('tries persist and reset', () => {
  const store = new ScoreStore();
  store.recordFailure(example);
  eq(new ScoreStore().triesLeft(example), 2, 'survives reload');
  store.resetAll();
  eq(new ScoreStore().triesLeft(example), 3);
});

test('store keeps best score per day', () => {
  const store = new ScoreStore();
  eq(store.submit(20, 'a', example, example.date).pointsAdded, 20);
  eq(store.submit(10, 'b', example, example.date).pointsAdded, 0);
  eq(store.submit(30, 'c', example, example.date).pointsAdded, 10);
  eq(store.totalPoints, 30);
  eq(new ScoreStore().totalPoints, 30, 'persists');
});

test('streaks only count same-day solves', () => {
  const store = new ScoreStore();
  const days = [0, 1, 2].map((i) => addDays(example.date, i));
  for (const d of days) store.submit(30, '', new DailyPuzzle(d), d);
  eq(store.currentStreak(days[2]), 3);
  eq(store.longestStreak(), 3);
  const earlier = addDays(example.date, -1);
  store.submit(30, '', new DailyPuzzle(earlier), days[2]);
  eq(store.longestStreak(), 3);
  eq(store.totalPoints, 120);
});

function storeWithWeek(scores, start) {
  localStorage.clear();
  const store = new ScoreStore();
  scores.forEach((score, i) => {
    const d = addDays(start.date, i);
    store.submit(score, '', new DailyPuzzle(d), d);
  });
  return store;
}

test('trophy needs five days and 100 points', () => {
  const sunday = puzzle(2026, 11, 8);
  const won = storeWithWeek([20, 20, 20, 20, 20], sunday);
  const week = won.weekSummary(sunday.date);
  eq([week.daysPlayed, week.points, week.earnedTrophy], [5, 100, true]);
  eq(won.trophyWeeks().length, 1);
  no(storeWithWeek([20, 20, 20, 20, 10], sunday).weekSummary(sunday.date).earnedTrophy, '90 points');
  no(storeWithWeek([30, 30, 30, 30], sunday).weekSummary(sunday.date).earnedTrophy, '4 days');
});

test('trophy days must fall in the same week', () => {
  eq(storeWithWeek([30, 30, 30, 30, 30], puzzle(2026, 11, 12)).trophyWeeks().length, 0);
});

test("catch-up solves don't count toward trophy", () => {
  const sunday = puzzle(2026, 11, 8);
  const store = storeWithWeek([30, 30, 30, 30], sunday);
  const friday = puzzle(2026, 11, 13);
  store.submit(30, '', friday, addDays(friday.date, 7));
  no(store.weekSummary(sunday.date).earnedTrophy);
});

test('timer excludes paused time', () => {
  const t = new SolveTimer();
  t.start(0);
  t.pause(5500);
  t.start(100000);
  ok(Math.abs(t.elapsed(102250) - 7.75) < 1e-9);
  t.reset(false, 0);
  eq(t.elapsed(50000), 0);
});

test('timer formats two decimals', () => {
  eq([12.3456, 7, 0.004].map(SolveTimer.format), ['12.35', '7.00', '0.00']);
});

test('ranks', () => {
  eq(currentRank(0).title, 'Novice');
  eq(currentRank(150).title, 'Number Cruncher');
  eq(nextRank(5000), null);
});

test('Junior leaves out √, round and int', () => {
  eq(MODES.junior.functions, []);
  for (const f of ['sqrt', 'round', 'int']) {
    no(canAppend(fn(f), [], MODES.junior), f);
    ok(canAppend(fn(f), [], MODES.standard), f);
  }
  eq(check(puzzle(2025, 5, 16, 'junior'), year, [fn('round'), d16, op('÷'), num(month, 5), CLOSE]), invalid('operationNotInJunior'));
  const lhs = [fn('int'), fn('sqrt'), y25, op('−'), fn('sqrt'), d16, CLOSE, CLOSE, CLOSE];
  eq(check(example, month, lhs), correct(30));
  eq(check(puzzle(2025, 4, 16, 'junior'), month, lhs), invalid('operationNotInJunior'));
});

test('Junior division must be whole', () => {
  const p = puzzle(2008, 2, 4, 'junior');
  eq(check(p, day, [num(year, 8), op('÷'), num(month, 2)]), correct(30));
  const lhs = [y25, op('÷'), d16, op('+'), d16];
  eq(check(puzzle(2025, 4, 16, 'junior'), month, lhs), invalid('divisionNotWhole'));
  eq(check(example, month, lhs), { kind: 'incorrect', value: 25 / 16 + 16 });
});

test('Junior operations are unlimited', () => {
  const two = num(month, 2), eight = num(year, 8);
  const lhs = [eight, op('÷'), two, op('+'), two, op('+'), two, op('+'), two, op('+'), two, op('−'), two, op('−'), two, op('−'), two, op('−'), two];
  eq(check(puzzle(2008, 2, 4, 'junior'), day, lhs), correct(10));
  eq(check(puzzle(2008, 2, 4), day, lhs), invalid('operationReused'));
  ok(canAppend(op('+'), lhs.slice(0, 9), MODES.junior));
  no(canAppend(op('+'), lhs.slice(0, 9), MODES.standard));
});

test('Junior solver follows Junior rules', () => {
  for (const [y, m, d] of [[2026, 11, 15], [2026, 11, 14], [2026, 11, 16], [2025, 12, 4], [2026, 8, 31]]) {
    const p = puzzle(y, m, d, 'junior');
    const s = solveBest(p);
    ok(s, `Junior answer for ${p.key}`);
    ok(!s.lhs.some((t) => t.t === 'fn' && t.f === 'sqrt'), s.text);
    eq(check(p, s.rhs, s.lhs), correct(s.points), s.text);
  }
  eq(solveBest(puzzle(2026, 11, 15, 'junior')).text, '11 + 15 = 26');
});

test('Junior keeps separate scores', () => {
  const standard = new ScoreStore('standard');
  const junior = new ScoreStore('junior');
  standard.submit(30, '', example);
  eq(standard.totalPoints, 30);
  eq(junior.totalPoints, 0);
  eq(new ScoreStore('standard').totalPoints, 30);
  eq(junior.puzzle(example.date).mode.id, 'junior');
});

test('version choice is remembered', () => {
  eq(settings.mode, null);
  settings.choose('junior');
  eq(settings.mode, 'junior');
  settings.askAgain();
  eq(settings.mode, null);
});

for (const f of failures) log(f);
log(`${passed} passed, ${failed} failed`);
globalThis.testResult = { passed, failed, failures };
