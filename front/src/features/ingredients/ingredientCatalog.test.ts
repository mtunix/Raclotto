import { ingredient, ingredientImport, ingredientReimport } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { ingredientCatalog } from "./ingredientCatalog";

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  reported = [];
  stopHearing = onChange((change) => reported.push(change));
});

afterEach(() => {
  stopHearing();
  setTransport(previous);
});

const changed = (sessionKey: string): Change[] => [{ type: "catalogChanged", sessionKey }];

it("create sends the session in the query and reports the change", async () => {
  fake.on("POST", "/ingredients", ingredient);
  const body = { name: "Leek", type: 1 as const, vegan: true, spicy: 1 };

  expect(await ingredientCatalog.create("create", body)).toEqual(ingredient);

  expect(fake.last("POST", "/ingredients")).toEqual({
    method: "POST",
    path: "/ingredients",
    query: { session_key: "create" },
    body,
  });
  expect(reported).toEqual(changed("create"));
});

it("update sends only the changed fields and reports the change", async () => {
  fake.on("PATCH", `/ingredients/${ingredient.id}`, { ...ingredient, spicy: 2 });

  await ingredientCatalog.update("update", ingredient.id, { spicy: 2 });

  expect(fake.last("PATCH", `/ingredients/${ingredient.id}`)?.body).toEqual({ spicy: 2 });
  expect(reported).toEqual(changed("update"));
});

it("remove checks the session and reports the change", async () => {
  fake.on("DELETE", `/ingredients/${ingredient.id}`, undefined);

  await ingredientCatalog.remove("remove", ingredient.id);

  expect(fake.last("DELETE", `/ingredients/${ingredient.id}`)?.query).toEqual({ session_key: "remove" });
  expect(reported).toEqual(changed("remove"));
});

it("refill names the ingredient in the body and reports the change", async () => {
  fake.on("POST", "/ingredients/refill", ingredient);

  await ingredientCatalog.refill("refill", ingredient.id);

  expect(fake.last("POST", "/ingredients/refill")?.body).toEqual({ id: ingredient.id });
  expect(reported).toEqual(changed("refill"));
});

it("import and reimport send the list and report the change", async () => {
  fake.on("POST", "/ingredients/import", ingredientImport);
  fake.on("POST", "/ingredients/reimport", ingredientReimport);
  const corn = { name: "Corn", type: 1 as const, vegan: true };

  expect(await ingredientCatalog.import("import", [corn])).toEqual(ingredientImport);
  expect(fake.last("POST", "/ingredients/import")).toMatchObject({
    query: { session_key: "import" },
    body: { ingredients: [corn] },
  });

  expect(await ingredientCatalog.reimport("reimport", [corn])).toEqual(ingredientReimport);
  expect(fake.last("POST", "/ingredients/reimport")?.query).toEqual({ session_key: "reimport" });
  expect(reported).toEqual([...changed("import"), ...changed("reimport")]);
});

it("a failed change reports nothing", async () => {
  fake.on("POST", "/ingredients/refill", () => {
    throw new Error("404");
  });

  await expect(ingredientCatalog.refill("failed", 999)).rejects.toThrow("404");

  expect(reported).toEqual([]);
});
