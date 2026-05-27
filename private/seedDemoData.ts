import { getExercisesBySplit } from './database';
import * as SQLite from 'expo-sqlite';

const db = SQLite.openDatabaseSync('fittrack.db');

// Starting and ending weights per exercise name
const PROGRESS: Record<string, { start: number; end: number; repsStart: number; repsEnd: number }> = {
  'Bench Press':              { start: 60,  end: 77.5, repsStart: 8,  repsEnd: 10 },
  'Dumbbell Lateral Raise':   { start: 8,   end: 14,   repsStart: 12, repsEnd: 15 },
  'Pec Deck Fly':             { start: 35,  end: 55,   repsStart: 10, repsEnd: 12 },
  'Tricep Pushdown (Bar)':    { start: 25,  end: 37.5, repsStart: 10, repsEnd: 12 },
  'Tricep Pushdown (Rope)':   { start: 20,  end: 30,   repsStart: 12, repsEnd: 15 },
  'Cable Lateral Raise':      { start: 8,   end: 14,   repsStart: 12, repsEnd: 15 },
  'Lat Pulldown':             { start: 50,  end: 67.5, repsStart: 8,  repsEnd: 10 },
  'Reverse Pec Deck':         { start: 30,  end: 47.5, repsStart: 12, repsEnd: 15 },
  'Seated Cable Row':         { start: 45,  end: 62.5, repsStart: 10, repsEnd: 12 },
  'Bicep Curl':               { start: 12,  end: 18,   repsStart: 10, repsEnd: 12 },
  'Lying Crunch Machine':     { start: 25,  end: 45,   repsStart: 15, repsEnd: 20 },
  'Seated Leg Curl':          { start: 30,  end: 47.5, repsStart: 10, repsEnd: 12 },
  'Lying Leg Curl':           { start: 25,  end: 40,   repsStart: 10, repsEnd: 12 },
  'Leg Extension':            { start: 35,  end: 55,   repsStart: 12, repsEnd: 15 },
  'Hip Adduction':            { start: 40,  end: 65,   repsStart: 15, repsEnd: 20 },
  'Hip Abduction':            { start: 35,  end: 60,   repsStart: 15, repsEnd: 20 },
  'Standing Calf Raise':      { start: 50,  end: 75,   repsStart: 15, repsEnd: 20 },
  'Glute Kickback':           { start: 20,  end: 37.5, repsStart: 12, repsEnd: 15 },
};

// 35 sessions over ~9 weeks (starting 2026-02-17)
const SESSION_PLAN: { date: string; split: 'push' | 'pull' | 'leg' }[] = [
  { date: '2026-02-17', split: 'push' }, { date: '2026-02-18', split: 'pull' },
  { date: '2026-02-20', split: 'leg' },  { date: '2026-02-22', split: 'push' },
  { date: '2026-02-23', split: 'pull' }, { date: '2026-02-25', split: 'leg' },
  { date: '2026-02-26', split: 'push' }, { date: '2026-02-28', split: 'pull' },
  { date: '2026-03-02', split: 'leg' },  { date: '2026-03-03', split: 'push' },
  { date: '2026-03-05', split: 'pull' }, { date: '2026-03-06', split: 'leg' },
  { date: '2026-03-08', split: 'push' }, { date: '2026-03-09', split: 'pull' },
  { date: '2026-03-11', split: 'leg' },  { date: '2026-03-12', split: 'push' },
  { date: '2026-03-14', split: 'pull' }, { date: '2026-03-15', split: 'leg' },
  { date: '2026-03-17', split: 'push' }, { date: '2026-03-19', split: 'pull' },
  { date: '2026-03-21', split: 'leg' },  { date: '2026-03-22', split: 'push' },
  { date: '2026-03-24', split: 'pull' }, { date: '2026-03-25', split: 'leg' },
  { date: '2026-03-27', split: 'push' }, { date: '2026-03-29', split: 'pull' },
  { date: '2026-03-30', split: 'leg' },  { date: '2026-04-01', split: 'push' },
  { date: '2026-04-03', split: 'pull' }, { date: '2026-04-04', split: 'leg' },
  { date: '2026-04-06', split: 'push' }, { date: '2026-04-08', split: 'pull' },
  { date: '2026-04-10', split: 'leg' },  { date: '2026-04-12', split: 'push' },
  { date: '2026-04-14', split: 'pull' },
];

function round25(val: number): number {
  return Math.round(val * 4) / 4; // round to nearest 0.25
}

function jitter(val: number, factor: number): number {
  // Occasionally plateau or small dip for realism
  const rand = Math.random();
  if (rand < 0.1) return val - 2.5; // bad day
  if (rand < 0.2) return val;       // plateau
  return val;
}

export function seedDemoData() {
  const existing = db.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM sessions');
  if (existing && existing.count > 0) return; // already seeded

  const total = SESSION_PLAN.length;

  for (let i = 0; i < total; i++) {
    const { date, split } = SESSION_PLAN[i];
    const factor = i / (total - 1); // 0.0 → 1.0

    const sessionResult = db.runSync(
      'INSERT INTO sessions (split_type, date) VALUES (?, ?)',
      [split, date]
    );
    const sessionId = sessionResult.lastInsertRowId;

    const exercises = getExercisesBySplit(split);

    for (const ex of exercises) {
      const prog = PROGRESS[ex.name];
      if (!prog) continue;

      const seResult = db.runSync(
        'INSERT INTO session_exercises (session_id, exercise_id, name) VALUES (?, ?, ?)',
        [sessionId, ex.id, ex.name]
      );
      const seId = seResult.lastInsertRowId;

      const baseWeight = round25(prog.start + factor * (prog.end - prog.start));
      const baseReps = Math.round(prog.repsStart + factor * (prog.repsEnd - prog.repsStart));

      // 3 sets with slight fatigue drop
      const sets = [
        { weight: jitter(baseWeight, factor), reps: baseReps },
        { weight: jitter(baseWeight, factor), reps: Math.max(baseReps - 1, prog.repsStart - 2) },
        { weight: jitter(baseWeight - 2.5 > 0 ? baseWeight : baseWeight, factor), reps: Math.max(baseReps - 2, prog.repsStart - 3) },
      ];

      for (let s = 0; s < sets.length; s++) {
        db.runSync(
          'INSERT INTO sets (session_exercise_id, set_number, weight_kg, reps) VALUES (?, ?, ?, ?)',
          [seId, s + 1, sets[s].weight, sets[s].reps]
        );
      }
    }
  }
}
