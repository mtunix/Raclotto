import { rollOutcome } from "../../../lib/api/__fixtures__/backendResponses";
import { Director, accentOf } from "./director";
import { chance } from "./motion";
import { PROGRAMME } from "./scenes";

const HOUR = 3_600_000;
const SURPRISES = PROGRAMME.surprises.map(({ id }) => id);
const REGULAR = [...PROGRAMME.openers, ...PROGRAMME.premieres.map(({ scene }) => scene)].map(({ id }) => id);
const EVENINGS = Array.from({ length: 200 }, (_, seed) => seed);

function memory(saved: Record<string, string> = {}) {
  return { getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => void (saved[key] = value) };
}

/** A table that rolls `rolls` pans, five minutes apart. */
function table(seed: number, storage = memory()) {
  const rnd = chance(seed);
  let drawn = 0;
  const random = () => rnd(drawn++);
  let time = 1_000 * HOUR;
  const open = () => new Director(PROGRAMME, { storage: () => storage, now: () => time, random });
  let director = open();
  return {
    evening(rolls: number, { reloads = false } = {}) {
      const played: string[] = [];
      for (let i = 0; i < rolls; i++) {
        if (reloads) director = open();
        played.push(director.next().id);
        director.played();
        time += HOUR / 12;
      }
      time += 20 * HOUR;
      return played;
    },
  };
}

const surprisesOf = (played: string[]) => played.flatMap((id, index) => (SURPRISES.includes(id) ? [index + 1] : []));

it("has something for everybody: at least twelve scenes and five surprises", () => {
  expect(REGULAR.length).toBeGreaterThanOrEqual(12);
  expect(SURPRISES.length).toBeGreaterThanOrEqual(5);
  expect(new Set([...REGULAR, ...SURPRISES]).size).toBe(REGULAR.length + SURPRISES.length);
});

it.each([false, true])("repeats no regular scene in an evening of 21 before all had their turn (reloading: %s)", (reloads) => {
  for (const seed of EVENINGS) {
    const regular = table(seed).evening(30, { reloads }).filter((id) => REGULAR.includes(id));

    expect(new Set(regular.slice(0, REGULAR.length)).size, `evening ${seed}`).toBe(REGULAR.length);
  }
});

it("never plays the same scene twice in a row, nor soon after, over many evenings", () => {
  for (const seed of EVENINGS.slice(0, 40)) {
    const guests = table(seed);
    const played = [30, 4, 30, 9, 30].flatMap((rolls) => guests.evening(rolls));

    played.forEach((id, index) => expect(played.slice(Math.max(0, index - 4), index), `roll ${index}`).not.toContain(id));
  }
});

it("still brings something new after roll fifteen", () => {
  for (const seed of EVENINGS) {
    const played = table(seed).evening(30);

    expect(played.slice(15).filter((id) => !played.slice(0, 15).includes(id)).length).toBeGreaterThanOrEqual(5);
  }
});

it("surprises first between the sixth and the tenth roll, then every eight to twelve", () => {
  for (const seed of EVENINGS) {
    const at = surprisesOf(table(seed).evening(60));

    expect(at[0]).toBeGreaterThanOrEqual(6);
    expect(at[0]).toBeLessThanOrEqual(10);
    at.slice(1).forEach((roll, index) => {
      expect(roll - at[index]).toBeGreaterThanOrEqual(8);
      expect(roll - at[index]).toBeLessThanOrEqual(12);
    });
  }
});

it("shows every surprise before one comes again", () => {
  for (const seed of EVENINGS.slice(0, 40)) {
    const seen = table(seed).evening(200).filter((id) => SURPRISES.includes(id));

    expect(new Set(seen.slice(0, SURPRISES.length)).size).toBe(SURPRISES.length);
    seen.forEach((id, index) => expect(id).not.toBe(seen[index + 1]));
  }
});

it("surprises guests of short evenings too, but never at their start", () => {
  for (const seed of EVENINGS) {
    const guests = table(seed);
    const evenings = [6, 6, 6, 6].map((rolls) => surprisesOf(guests.evening(rolls)));

    expect(evenings.flat().length).toBeGreaterThan(0);
    evenings.flat().forEach((roll) => expect(roll).toBeGreaterThan(4));
  }
});

it("names the same scene until it was played", () => {
  const director = new Director(PROGRAMME, { storage: () => memory() });

  expect(director.next()).toBe(director.next());
});

it("goes on without storage", () => {
  const director = new Director(PROGRAMME, {
    storage: () => {
      throw new Error("denied");
    },
  });

  const played = Array.from({ length: 10 }, () => {
    const { id } = director.next();
    director.played();
    return id;
  });

  expect(new Set(played).size).toBe(10);
});

it.each(["{", "null", "[]", '{"rolls":"many"}', '{"rolls":1,"at":1,"surpriseIn":2,"round":[1],"surprises":[],"played":[]}'])(
  "starts anew from a memory it can't read: %s",
  (saved) => {
    const director = new Director(PROGRAMME, { storage: () => memory({ "raclotto-stage": saved }) });

    expect(PROGRAMME.openers).toContain(director.next());
  },
);

describe("the finish of a pan", () => {
  const plain = { ...rollOutcome.pan, highlights: [], rolled_cheese: false, cheese_level: null, ingredients: rollOutcome.pan.ingredients.map((ingredient) => ({ ...ingredient, spicy: 0 })) };
  const [first, ...others] = plain.ingredients;
  const always = () => 0;
  const never = () => 0.99;

  it("is always gold for a golden pan", () => {
    expect(accentOf({ ...plain, highlights: ["golden_pan"] }, never)).toBe("gold");
  });

  it("is fire now and then for a very hot one", () => {
    const hot = { ...plain, ingredients: [{ ...first, spicy: 3 }, ...others] };

    expect(accentOf(hot, always)).toBe("fire");
    expect(accentOf(hot, never)).toBe("none");
    expect(accentOf({ ...plain, ingredients: [{ ...first, spicy: 2 }, ...others] }, always)).toBe("none");
  });

  it("is cheese only for a pan that got much of it", () => {
    expect(accentOf({ ...plain, rolled_cheese: true, cheese_level: 8 }, always)).toBe("cheese");
    expect(accentOf({ ...plain, rolled_cheese: true, cheese_level: 2 }, always)).toBe("none");
    expect(accentOf({ ...plain, rolled_cheese: false, cheese_level: 8 }, always)).toBe("none");
  });

  it("is nothing special otherwise", () => {
    expect(accentOf(plain, always)).toBe("none");
  });
});
