import { ingredient, ingredientImport, ingredientReimport, ingredientsForUser } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport, type RecordedRequest } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { ApiErrorCode, type IngredientForUserDto, type UpdateIngredientBody } from "../../api/generated/model";
import { importsUnderway, ingredientCatalog, StaleCheck } from "./ingredientCatalog";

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

  await ingredientCatalog.update("update", ingredient, { spicy: 2 });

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

describe("a check that comes after someone else's change", () => {
  const read: IngredientForUserDto = { ...ingredientsForUser[0], nuts: false, egg: false, allergens_checked: false, label_version: "read" };
  const path = `/ingredients/${read.id}`;
  const check = { nuts: true, allergens_checked: true, label_version: read.label_version };
  let stored: IngredientForUserDto;
  const patches = () => fake.requests.filter((request) => request.method === "PATCH").map((request) => request.body);

  function refusal(code: ApiErrorCode): Error {
    return Object.assign(new Error("409"), { response: { status: 409, data: { errors: [{ code }] } } });
  }

  /** The server after the other person's change. */
  function changedTo(theirs: Partial<IngredientForUserDto>, code: ApiErrorCode = ApiErrorCode.ingredient_changed) {
    stored = { ...read, ...theirs, label_version: "theirs" };
    fake.on("GET", path, () => stored).on("PATCH", path, (request: RecordedRequest) => {
      const body = request.body as UpdateIngredientBody;
      if (body.allergens_checked && body.label_version !== stored.label_version) throw refusal(code);
      stored = { ...stored, ...body, allergens_checked: body.allergens_checked ?? false, label_version: "mine" };
      return stored;
    });
  }

  const refused = async (body: UpdateIngredientBody = check) => {
    const error: unknown = await ingredientCatalog.update("stale", read, body).catch((e: unknown) => e);
    expect(reported).toEqual(changed("stale"));
    return error;
  };

  it("adds the allergens marked at once, which takes back the other person's check", async () => {
    changedTo({ egg: true, allergens_checked: true });

    expect(await refused()).toMatchObject({ response: { status: 409 }, marked: { kind: "added" } });

    expect(stored).toMatchObject({ nuts: true, egg: true, allergens_checked: false });
    expect(patches()).toEqual([check, { nuts: true }]);
  });

  it.each<[string, Partial<IngredientForUserDto>]>([
    ["renamed", { name: "Quince paste" }],
    ["reused for another session's", { session_id: 99 }],
  ])("adds nothing to an ingredient %s", async (_case, theirs) => {
    changedTo(theirs);

    expect(await refused()).toMatchObject({ marked: { kind: "renamed", name: stored.name } });

    expect(patches()).toEqual([check]);
  });

  it("says when they could not be added", async () => {
    changedTo({ allergens_checked: true });
    fake.on("PATCH", path, (request: RecordedRequest) => {
      throw (request.body as UpdateIngredientBody).allergens_checked ? refusal(ApiErrorCode.ingredient_changed) : new Error("offline");
    });

    expect(await refused()).toMatchObject({ marked: { kind: "failed" } });
  });

  it("leaves an ingredient alone that lacks none of them", async () => {
    changedTo({ nuts: true, allergens_checked: true });

    expect(await refused()).toMatchObject({ marked: { kind: "none" } });
    expect(patches()).toEqual([check]);

    expect(stored.allergens_checked).toBe(true);
  });

  it("adds nothing after any other refusal", async () => {
    changedTo({ allergens_checked: true }, ApiErrorCode.session_closed);

    expect(await refused()).not.toBeInstanceOf(StaleCheck);

    expect(patches()).toEqual([check]);
  });
});

describe("the imports under way", () => {
  const list = [{ name: "Corn", type: 1 as const, vegan: true }];

  /** Requests to `path` wait; the result settles the one at `index` with what `answer` gives or throws. */
  function hold(path: string) {
    const settle: ((answer: () => unknown) => void)[] = [];
    fake.on("POST", path, () => new Promise((resolve) => settle.push((answer) => resolve(Promise.resolve().then(answer)))));
    return settle;
  }
  const fail = (failure: object) => () => { throw Object.assign(new Error("failed"), failure); };

  it.each([
    ["import", "/ingredients/import", () => ingredientImport, "arrived"],
    ["import", "/ingredients/import", fail({}), "unclear"],
    ["import", "/ingredients/import", fail({ status: 502 }), "unclear"],
    ["import", "/ingredients/import", fail({ status: 422 }), "refused"],
    ["reimport", "/ingredients/reimport", () => ingredientReimport, "arrived"],
  ] as const)("knows for its session alone that an %s to %s is sent, and what came of it", async (kind, path, answer, outcome) => {
    const settle = hold(path);
    const sent = ingredientCatalog[kind]("slow", list).catch(() => undefined);
    const underway = importsUnderway("slow");

    expect(underway).toBeDefined();
    expect(importsUnderway("another")).toBeUndefined();
    settle[0](answer);
    await sent;
    expect(importsUnderway("slow")).toBeUndefined();
    expect(await underway).toBe(outcome);
  });

  it.each([
    ["the last sent", [1, 0]],
    ["the first sent", [0, 1]],
  ])("waits for all of them when %s settles first, and says the least certain outcome", async (_, order) => {
    const settle = hold("/ingredients/import");
    const answers = [fail({}), () => ingredientImport];
    const sent = [1, 2].map(() => ingredientCatalog.import("several", list).catch(() => undefined));
    const told = vi.fn();
    void importsUnderway("several")?.then(told);

    settle[order[0]](answers[order[0]]);
    await sent[order[0]];
    expect(importsUnderway("several")).toBeDefined();
    expect(told).not.toHaveBeenCalled();
    settle[order[1]](answers[order[1]]);
    await sent[order[1]];
    await vi.waitFor(() => expect(told).toHaveBeenCalledExactlyOnceWith("unclear"));
    expect(importsUnderway("several")).toBeUndefined();
  });
});
