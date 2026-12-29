// Notes, modes, the one melody everything is made of, and how chords walk into each other.
export const mod = (a, n) => ((a % n) + n) % n, mtof = m => 440 * 2 ** ((m - 69) / 12);
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const pc = s => mod(LETTER[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0), 12);
export const MODES = { aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], hijaz: [0, 1, 4, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], gold: [0, 2, 4, 5, 7, 8, 10] };
/** scale step d (0 = tonic, 7 = the octave) as a midi note */
export const degree = (tonic, mode, d) => tonic + 12 * Math.floor(d / 7) + MODES[mode][mod(d, 7)];

/** Six notes that fall and get up again: 8 6 5 · 2 3 5, as [scale step, beats]. Asleep, the sixth and the third lean on their neighbours by a semitone;
 *  reborn (in major) it is pentatonic: every semitone in it has healed. The star dies after the first four. */
export const MOTIF = [[7, 1.5], [5, .5], [4, 2], [1, 1], [2, 1], [4, 2]];
/** the melody whole: eight bars, heard only where the world is alive */
export const TUNE = [...MOTIF, [7, 1.5], [8, .5], [9, 2], [8, 1], [5, 1], [7, 2], [9, 1.5], [7, .5], [5, 2], [4, 1], [5, 1], [7, 2], [8, 1.5], [7, .5], [5, 1], [4, 1], [2, 1], [1, 1], [0, 2]];
/** what it becomes over I I⁶ IV Vsus ♭VI ♭VII I I when the wave runs: four bars of the melody, then stairs (semitones above the tonic) */
export const SUMMIT = [[15, 1.5], [12, .5], [8, 2], [10, 1], [12, 1], [14, 2], [16, 4], [19, 4]];

/** 'D: D F# A E | G: G B D' → [{ bass, tones }] in pitch classes */
export const chords = s => s.split('|').map(x => { const [b, t] = x.split(':'); return { bass: pc(b.trim()), tones: t.trim().split(/\s+/).map(pc) }; });
/** the chord note closest to m */
export const near = (m, tones) => { m = Math.round(m); for (let k = 0; k < 12; k++) { if (tones.includes(mod(m - k, 12))) return m - k; if (tones.includes(mod(m + k, 12))) return m + k; } return m; };
/** every chord note from lo to hi */
export const ladder = (tones, lo, hi) => { const o = []; for (let m = Math.ceil(lo); m <= hi; m++) if (tones.includes(mod(m, 12))) o.push(m); return o; };

/** ranges run from the top voice to the bass. Small steps, every colour of the chord present, nobody crosses, nothing thick down low */
export function voicing(ch, ranges, prev) {
  let beam = [{ n: [], c: 0 }]; const last = ranges.length - 1;
  for (let i = 0; i <= last; i++) {
    const [lo, hi] = ranges[i], next = [], was = prev?.[i];
    for (const b of beam) for (let m = lo; m <= hi; m++) {
      if (i === last ? mod(m, 12) !== ch.bass : !ch.tones.includes(mod(m, 12))) continue; const up = b.n[i - 1]; if (up !== undefined && m > up) continue;
      const step = was ? Math.abs(m - was) : 0; let c = b.c + (was ? step + (step > 4 ? 3 : 0) : Math.abs(m - (lo + hi) / 2) * .4); if (i === 0 && was && !step) c += 1; if (up !== undefined) c += up === m ? 3 : up - m > 12 ? 4 : m < 55 && up - m < 5 ? 5 : 0; next.push({ n: [...b.n, m], c });
    }
    if (!next.length) return prev || ranges.map(([a, b]) => near((a + b) / 2, ch.tones)); next.sort((a, b) => a.c - b.c); beam = next.slice(0, 48);
  }
  let best = null; for (const b of beam) {
    const have = new Set(b.n.map(m => mod(m, 12))); let c = b.c + ch.tones.filter(p => !have.has(p)).length * 6;
    if (prev) for (let i = 0; i < last; i++) { const a0 = prev[i] - prev[i + 1], a1 = b.n[i] - b.n[i + 1]; if (prev[i] !== b.n[i] && a0 === a1 && (a0 % 12 === 7 || a0 % 12 === 0)) c += 2; } // no marching fifths
    if (!best || c < best.c) best = { n: b.n, c };
  }
  return best.n;
}
export const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
