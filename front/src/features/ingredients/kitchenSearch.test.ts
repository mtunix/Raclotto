import { searched } from "./kitchenSearch";

const named = (...names: (string | null)[]) => names.map((name) => ({ name }));
const found = (search: string, ...names: (string | null)[]) => searched(named(...names), search).map((item) => item.name);

it.each([
  ["kase", "Raclettekäse"],
  ["KÄSE", "Raclettekase"],
  ["jalapeno", "Jalapeños"],
  ["sosse", "Süße Soße"],
  [" creme  fraiche ", "Crème fraîche"],
])("finds by %j what is called %j", (search, name) => {
  expect(found(search, name)).toEqual([name]);
});

it("keeps the order and leaves out what doesn't match, nameless ones too", () => {
  expect(found("ei", "Wachteleier", "Mais", null, "Eisbergsalat")).toEqual(["Wachteleier", "Eisbergsalat"]);
});

it("finds everything while nothing is searched for", () => {
  expect(found("  ", "Mais", null)).toEqual(["Mais", null]);
});
