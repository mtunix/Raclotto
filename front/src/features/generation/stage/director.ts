import type { PanDto } from "../../../api/generated/model";
import { between, pick } from "./motion";
import type { Accent, Scene } from "./scene";
import type { Programme } from "./scenes";

/**
 * Chooses the scene of each roll, so an evening doesn't repeat itself. No regular scene comes again before every other
 * one on offer had its turn, some join only later in the evening, and a rare one surprises every eight to twelve rolls,
 * never at the start. What was played is remembered on the device, over reloads and from one evening to the next.
 */

const STORAGE_KEY = "raclotto-stage";
/** After a pause this long, in milliseconds, it is another evening. */
const EVENING_GAP = 8 * 3_600_000;
const FIRST_SURPRISE = [6, 10] as const;
const NEXT_SURPRISE = [8, 12] as const;
/** The first rolls of an evening stay without a surprise, even one due from the last. */
const QUIET_ROLLS = 4;
/** What was played last stays away this long, also when a new turn for everybody begins. */
const REST = 5;

export interface Memory {
  /** Rolls of this evening. */
  rolls: number;
  /** When the last one was, in milliseconds. */
  at: number;
  /** Rolls until the next surprise, that one included. */
  surpriseIn: number;
  /** Ids of the scenes that had their turn, until everybody had. */
  round: string[];
  surprises: string[];
  /** The scenes of this evening and the last few before it, the newest last. */
  played: string[];
}

interface Surroundings {
  storage?: () => Pick<Storage, "getItem" | "setItem">;
  now?: () => number;
  random?: () => number;
}

const LONGEST_MEMORY = 60;

export class Director {
  private readonly programme: Programme;
  private readonly storage: () => Pick<Storage, "getItem" | "setItem">;
  private readonly now: () => number;
  private readonly random: () => number;
  private memory: Memory;
  private planned: Scene | null = null;

  constructor(programme: Programme, { storage = () => window.localStorage, now = Date.now, random = Math.random }: Surroundings = {}) {
    this.programme = programme;
    this.storage = storage;
    this.now = now;
    this.random = random;
    this.memory = this.recall();
  }

  /** The scene of the next roll; the same one until it is `played`. */
  next(): Scene {
    this.planned ??= this.plan();
    return this.planned;
  }

  /** The next scene is on: it had its turn. */
  played() {
    const scene = this.next();
    const { rolls, surpriseIn, round, surprises, played } = this.tonight();
    const rare = this.programme.surprises.includes(scene);
    this.memory = {
      rolls: rolls + 1,
      at: this.now(),
      surpriseIn: rare ? this.within(NEXT_SURPRISE) : surpriseIn - 1,
      round: rare ? round : turnOf(scene, round, this.onOffer(rolls + 1)),
      surprises: rare ? turnOf(scene, surprises, this.programme.surprises) : surprises,
      played: [...played, scene.id].slice(-LONGEST_MEMORY),
    };
    this.planned = null;
    try {
      this.storage().setItem(STORAGE_KEY, JSON.stringify(this.memory));
    } catch {
      // Storage can be unavailable (private windows); it is then remembered as long as the page.
    }
  }

  private plan(): Scene {
    const { rolls, surpriseIn, round, surprises, played } = this.tonight();
    const roll = rolls + 1;
    if (surpriseIn <= 1 && roll > QUIET_ROLLS) return this.choose(this.programme.surprises, surprises, played);
    const seen = rolls > 0 ? played.slice(-rolls) : [];
    const premiere = this.programme.premieres.find(
      ({ from, scene }) => from <= roll && !round.includes(scene.id) && !seen.includes(scene.id),
    );
    return premiere?.scene ?? this.choose(this.onOffer(roll), round, played);
  }

  private choose(scenes: readonly Scene[], hadTurn: readonly string[], played: readonly string[]): Scene {
    const waiting = scenes.filter(({ id }) => !hadTurn.includes(id));
    // Surprises are further apart than that; the last one stays away all the same.
    const latest = [...played.slice(-REST), ...played.filter((played) => scenes.some(({ id }) => id === played)).slice(-1)];
    const rested = waiting.filter(({ id }) => !latest.includes(id));
    return pick(this.random(), rested.length > 0 ? rested : waiting);
  }

  /** The regular scenes for the evening's roll of that number. */
  private onOffer(roll: number): Scene[] {
    const { openers, premieres } = this.programme;
    return [...openers, ...premieres.filter(({ from }) => from <= roll).map(({ scene }) => scene)];
  }

  /** The memory as a roll now finds it. */
  private tonight(): Memory {
    const { memory } = this;
    return this.now() - memory.at > EVENING_GAP ? { ...memory, rolls: 0 } : memory;
  }

  private within([from, to]: readonly [number, number]): number {
    return Math.floor(between(this.random(), from, to + 1));
  }

  private recall(): Memory {
    const fresh = { rolls: 0, at: this.now(), surpriseIn: this.within(FIRST_SURPRISE), round: [], surprises: [], played: [] };
    try {
      return remembered(JSON.parse(this.storage().getItem(STORAGE_KEY) ?? "null")) ?? fresh;
    } catch {
      return fresh;
    }
  }
}

/** Who had a turn once this scene did: nobody, when it was the last one waiting. */
function turnOf(scene: Scene, hadTurn: readonly string[], onOffer: readonly Scene[]): string[] {
  const now = [...hadTurn, scene.id];
  return onOffer.every(({ id }) => now.includes(id)) ? [] : now;
}

function remembered(saved: unknown): Memory | null {
  if (typeof saved !== "object" || saved === null) return null;
  const { rolls, at, surpriseIn, round, surprises, played } = saved as Record<keyof Memory, unknown>;
  if (![rolls, at, surpriseIn].every(Number.isFinite)) return null;
  if (![round, surprises, played].every((ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string"))) return null;
  return saved as Memory;
}

const HOT = 3;
const MUCH_CHEESE = 7;

/** What the finish of a pan shows: gold for a golden one, and now and then fire or cheese, for a hot or cheesy one. */
export function accentOf({ highlights, ingredients, rolled_cheese, cheese_level }: PanDto, random: () => number = Math.random): Accent {
  if (highlights.includes("golden_pan")) return "gold";
  if (ingredients.some(({ spicy }) => spicy >= HOT) && random() < 0.6) return "fire";
  if (rolled_cheese && (cheese_level ?? 0) >= MUCH_CHEESE && random() < 0.5) return "cheese";
  return "none";
}
