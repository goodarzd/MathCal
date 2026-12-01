// Scores, tries, streaks, weekly trophies, badges and ranks — a port of the iOS Store folder.
// Everything is saved in the browser's localStorage, one set per version (Standard / Junior).

import { DailyPuzzle, MAX_TRIES, PERFECT, dateKey, dateFromKey, startOfDay, addDays, sameDay } from './logic.js';

/** localStorage that never throws (private browsing can block it). */
export const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* not saved */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

function readJSON(key) {
  try { return JSON.parse(storage.get(key)) ?? {}; } catch { return {}; }
}

export const WEEKLY = { minDays: 5, minPoints: 100 };

/** The calendar week (Sunday to Saturday) containing a date. */
export function weekOf(date) {
  const start = addDays(startOfDay(date), -startOfDay(date).getDay());
  return { start, end: addDays(start, 7) };
}

export function weekRangeText(start, end) {
  const last = addDays(end, -1);
  const a = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const b = last.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${a} – ${b}`;
}

function summary(start, end, solves) {
  const daysPlayed = solves.length;
  const points = solves.reduce((s, x) => s + x.score, 0);
  return {
    start, end, daysPlayed, points,
    earnedTrophy: daysPlayed >= WEEKLY.minDays && points >= WEEKLY.minPoints,
    dayProgress: Math.min(1, daysPlayed / WEEKLY.minDays),
    pointProgress: Math.min(1, points / WEEKLY.minPoints),
    rangeText: weekRangeText(start, end),
  };
}

export class ScoreStore {
  constructor(modeId = 'standard') {
    this.mode = modeId;
    // Same key names as the iPhone app (Standard keeps the original ones).
    const prefix = modeId === 'standard' ? 'MathCal' : `MathCal.${modeId}`;
    this.recordsKey = `${prefix}.records.v1`;
    this.failuresKey = `${prefix}.failedTries.v1`;
    this.records = readJSON(this.recordsKey);
    this.failedTries = readJSON(this.failuresKey);
  }

  puzzle(date) { return new DailyPuzzle(date, this.mode); }

  // Tries
  failures(puzzle) { return this.failedTries[puzzle.key] ?? 0; }
  triesLeft(puzzle) { return Math.max(0, MAX_TRIES - this.failures(puzzle)); }
  isTurnOver(puzzle) { return this.triesLeft(puzzle) === 0; }

  /** Records a wrong check and returns how many tries are left. */
  recordFailure(puzzle) {
    if (this.isTurnOver(puzzle)) return 0;
    this.failedTries[puzzle.key] = this.failures(puzzle) + 1;
    storage.set(this.failuresKey, JSON.stringify(this.failedTries));
    return this.triesLeft(puzzle);
  }

  record(puzzle) { return this.records[puzzle.key] ?? null; }

  /** Keeps only the best score per day; the total grows by the improvement. */
  submit(points, equation, puzzle, now = new Date()) {
    const previous = this.records[puzzle.key];
    if (previous && previous.bestScore >= points) {
      return { pointsAdded: 0, isNewBest: false, previousBest: previous.bestScore };
    }
    const onTheDay = previous ? previous.solvedOnTheDay : sameDay(puzzle.date, now);
    this.records[puzzle.key] = { bestScore: points, equation, solvedOnTheDay: onTheDay };
    this.save();
    return {
      pointsAdded: points - (previous?.bestScore ?? 0),
      isNewBest: true,
      previousBest: previous?.bestScore ?? null,
    };
  }

  resetAll() {
    this.records = {};
    this.failedTries = {};
    storage.remove(this.failuresKey);
    this.save();
  }

  save() { storage.set(this.recordsKey, JSON.stringify(this.records)); }

  // Derived stats
  get totalPoints() { return Object.values(this.records).reduce((s, r) => s + r.bestScore, 0); }
  get daysSolved() { return Object.keys(this.records).length; }
  get perfectDays() { return Object.values(this.records).filter((r) => r.bestScore === PERFECT).length; }

  countsForStreak(date) { return this.records[dateKey(date)]?.solvedOnTheDay === true; }

  /** Consecutive days solved on the day, ending today (or yesterday if today isn't solved yet). */
  currentStreak(today = new Date()) {
    let day = startOfDay(today);
    if (!this.countsForStreak(day)) day = addDays(day, -1);
    let streak = 0;
    while (this.countsForStreak(day)) { streak++; day = addDays(day, -1); }
    return streak;
  }

  /** Days solved on their own day, with that day's best score, oldest first. */
  onTheDaySolves() {
    return Object.entries(this.records)
      .filter(([, r]) => r.solvedOnTheDay)
      .map(([key, r]) => ({ date: dateFromKey(key), score: r.bestScore }))
      .sort((a, b) => a.date - b.date);
  }

  longestStreak() {
    let longest = 0, run = 0, previous = null;
    for (const { date } of this.onTheDaySolves()) {
      run = previous && sameDay(addDays(previous, 1), date) ? run + 1 : 1;
      longest = Math.max(longest, run);
      previous = date;
    }
    return longest;
  }

  /** Progress for the calendar week containing `date` (only puzzles solved on their own day count). */
  weekSummary(date) {
    const { start, end } = weekOf(date);
    const solves = this.onTheDaySolves().filter((s) => s.date >= start && s.date < end);
    return summary(start, end, solves);
  }

  /** Every week that earned a trophy, most recent first. */
  trophyWeeks() {
    const starts = new Map();
    for (const s of this.onTheDaySolves()) {
      const { start } = weekOf(s.date);
      starts.set(dateKey(start), start);
    }
    return [...starts.values()]
      .map((start) => this.weekSummary(start))
      .filter((w) => w.earnedTrophy)
      .sort((a, b) => b.start - a.start);
  }

  pointsInMonthOf(date) {
    const prefix = dateKey(date).slice(0, 7);
    const month = Object.entries(this.records).filter(([k]) => k.startsWith(prefix));
    return { points: month.reduce((s, [, r]) => s + r.bestScore, 0), days: month.length };
  }

  stats(today = new Date()) {
    return {
      totalPoints: this.totalPoints,
      daysSolved: this.daysSolved,
      perfectDays: this.perfectDays,
      currentStreak: this.currentStreak(today),
      longestStreak: this.longestStreak(),
    };
  }
}

export const BADGES = [
  { id: 'firstSolve', title: 'First Equation', detail: 'Solve your first puzzle', icon: '✓', unlocked: (s) => s.daysSolved >= 1 },
  { id: 'perfectDay', title: 'Perfect Day', detail: 'Score 30 points on a day', icon: '★', unlocked: (s) => s.perfectDays >= 1 },
  { id: 'hatTrick', title: 'Hat Trick', detail: '3-day streak', icon: '🔥', unlocked: (s) => s.longestStreak >= 3 },
  { id: 'century', title: 'Century', detail: 'Earn 100 points', icon: '100', unlocked: (s) => s.totalPoints >= 100 },
  { id: 'weekWarrior', title: 'Week Warrior', detail: '7-day streak', icon: '7', unlocked: (s) => s.longestStreak >= 7 },
  { id: 'perfectTen', title: 'Perfect Ten', detail: '10 perfect days', icon: '✦', unlocked: (s) => s.perfectDays >= 10 },
  { id: 'fiveHundred', title: 'High Five Hundred', detail: 'Earn 500 points', icon: '♛', unlocked: (s) => s.totalPoints >= 500 },
  { id: 'monthMarathon', title: 'Month Marathon', detail: '30-day streak', icon: '30', unlocked: (s) => s.longestStreak >= 30 },
];

export const RANKS = [
  { title: 'Novice', minPoints: 0 },
  { title: 'Apprentice', minPoints: 60 },
  { title: 'Number Cruncher', minPoints: 150 },
  { title: 'Equation Ace', minPoints: 300 },
  { title: 'Calendar Wizard', minPoints: 600 },
  { title: 'Grand Mathemagician', minPoints: 1000 },
];

export function currentRank(points) {
  return [...RANKS].reverse().find((r) => points >= r.minPoints) ?? RANKS[0];
}
export function nextRank(points) {
  return RANKS.find((r) => r.minPoints > points) ?? null;
}
export function rankProgress(points) {
  const next = nextRank(points);
  if (!next) return 1;
  const cur = currentRank(points);
  return (points - cur.minPoints) / (next.minPoints - cur.minPoints);
}

/** Which version the player chose (null until they choose). */
export const settings = {
  modeKey: 'MathCal.mode',
  get mode() {
    const m = storage.get(this.modeKey);
    return m === 'standard' || m === 'junior' ? m : null;
  },
  choose(mode) { storage.set(this.modeKey, mode); },
  askAgain() { storage.remove(this.modeKey); },
};
