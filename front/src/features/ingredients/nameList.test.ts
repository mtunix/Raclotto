import { IngredientType } from "../../api/generated/model";
import { ALLERGENS } from "../../model/diet";
import { MAX_NAME_LENGTH } from "../../model/limits";
import { type Choices, ingredientsNamed, isChosen, type ListedName, namesIn, readNameList, withChoice, withoutTicks } from "./nameList";

describe("the names in a text", () => {
  it("takes one per line, with any line ends and without blank lines", () => {
    expect(namesIn("Mais\r\n\r\nZucchini\n  \n\u200B\nLauch\rSpeck\n")).toEqual(["Mais", "Zucchini", "Lauch", "Speck"]);
  });

  it.each([
    ["- Mais", "Mais"],
    ["-Mais", "Mais"],
    ["  * Mais", "Mais"],
    ["•\tMais", "Mais"],
    ["– Mais", "Mais"],
    ["- [ ] Mais", "Mais"],
    ["- [x] Mais", "Mais"],
    ["\u2610 Mais", "Mais"],
    ["\u2611\uFE0F Mais", "Mais"],
    ["- \u2713 Mais", "Mais"],
    ["\u2714\uFE0FMais", "Mais"],
    ["\u2192 Mais", "Mais"],
    ["1. Mais", "Mais"],
    ["12) Mais", "Mais"],
    ["3.Mais", "Mais"],
    ["Mais,", "Mais"],
    ["Mais ; ", "Mais"],
    ["Rote   Bete", "Rote Bete"],
    ["Ka\u0308se", "Käse"],
  ])("reads %j as %j", (line, name) => {
    expect(namesIn(line)).toEqual([name]);
  });

  it.each(["3 Käse Mix", "1.5 % Milch", "Eier, hart gekocht", "Sweet-Chili-Soße", "7-Kräuter-Quark"])("leaves %j as it is", (name) => {
    expect(namesIn(name)).toEqual([name]);
  });

  it("finds none in what is only bullets and commas", () => {
    expect(namesIn("-\n ,\n1.\n•\n\u2610\n\u2714\uFE0F")).toEqual([]);
  });
});

describe("a list read against the kitchen", () => {
  const kitchen = [
    { name: "Mais", available: true },
    { name: "Speck", available: false },
    { name: null, available: true },
  ];
  const problems = (text: string) => readNameList(text, kitchen).map(({ name, problem }) => [name, problem]);

  it("marks what is there already, what is unavailable and what the list repeats", () => {
    expect(problems("Lauch\nMAIS\nspeck\nlauch\nBirne")).toEqual([
      ["Lauch", null],
      ["MAIS", "there"],
      ["speck", "unavailable"],
      ["lauch", "repeated"],
      ["Birne", null],
    ]);
  });

  it("flags a name that is too long and keeps all of it", () => {
    const longest = "x".repeat(MAX_NAME_LENGTH);
    expect(problems(`${longest}\n${longest}y`)).toEqual([[longest, null], [`${longest}y`, "tooLong"]]);
  });

  it("chooses what nothing speaks against, until the user says otherwise", () => {
    const list = readNameList(`Lauch\nBirne\nMais\nlauch\n${"x".repeat(MAX_NAME_LENGTH + 1)}`, kitchen);
    const chosen = (choices: [ListedName, boolean][]) => {
      const made = choices.reduce<Choices>((before, [line, on]) => withChoice(before, line, on), new Map());
      return list.filter((line) => isChosen(line, made)).map((line) => line.name);
    };
    const [, pear, corn, secondLeek, tooLong] = list;

    expect(chosen([])).toEqual(["Lauch", "Birne"]);
    expect(chosen([[pear, false], [corn, true], [secondLeek, true], [tooLong, true]])).toEqual(["Lauch", "Mais", "lauch"]);
  });

  it("keeps a choice with its name when lines come and go, and when someone else adds the same", () => {
    const [pear] = readNameList("Birne", []);
    const [, moved] = readNameList("Lauch\n- birne", [{ name: "Birne", available: true }]);

    expect(moved.key).toBe(pear.key);
    expect(isChosen(moved, withChoice(new Map(), pear, false))).toBe(false);
  });

  it("lets go of a tick once someone else added the name, unless it was ticked although it is there", () => {
    const [before] = readNameList("Birne", []);
    const [after] = readNameList("Birne", [{ name: "Birne", available: true }]);

    expect(isChosen(after, withChoice(withChoice(new Map(), before, false), before, true))).toBe(false);
    expect(isChosen(after, withChoice(new Map(), after, true))).toBe(true);
  });

  it("can forget the ticks and keep what was unticked", () => {
    const [pear, corn] = readNameList("Birne\nMais", kitchen);
    const left = withoutTicks(withChoice(withChoice(new Map(), pear, false), corn, true));

    expect([pear, corn].map((line) => isChosen(line, left))).toEqual([false, false]);
    expect(left.size).toBe(1);
  });
});

it("gives them all one type and category, and says nothing about allergens", () => {
  const [bacon, ...rest] = ingredientsNamed(readNameList("Speck\nSalami", []), IngredientType.FILL, "meat");

  expect(bacon).toEqual({ name: "Speck", type: IngredientType.FILL, meat: true, vegetarian: false, vegan: false, fish: false });
  expect(rest.map((ingredient) => ingredient.name)).toEqual(["Salami"]);
  for (const field of [...ALLERGENS, "allergens_checked"]) expect(bacon).not.toHaveProperty(field);
});
