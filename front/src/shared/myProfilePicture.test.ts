import type { MeDto, ProfilePictureDto } from "../api/generated/model";
import { useAuthStore } from "../AuthSlice";
import { generatedPicture, me, pictureHistory } from "../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport, type Transport } from "../lib/api/transport";
import { changeMyPicture, chooseCandidatePicture, generateMyPicture } from "./myProfilePicture";

const [current, older] = pictureHistory;

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  useAuthStore.setState({ user: me });
  reported = [];
  stopHearing = onChange((change) => reported.push(change));
});

afterEach(() => {
  stopHearing();
  setTransport(previous);
});

it("choosing a candidate posts for the picture and reports it", async () => {
  fake.on("POST", `/images/set-candidate-picture/${older.id}`, undefined);

  await chooseCandidatePicture(1, older.id);

  expect(fake.last("POST", `/images/set-candidate-picture/${older.id}`)).toEqual({
    method: "POST",
    path: `/images/set-candidate-picture/${older.id}`,
    query: undefined,
    body: undefined,
  });
  expect(reported).toEqual([{ type: "candidatePictureChosen", userId: 1 }]);
});

it("a refused choice reports nothing", async () => {
  fake.on("POST", `/images/set-candidate-picture/${older.id}`, () => {
    throw new Error("403");
  });

  await expect(chooseCandidatePicture(2, older.id)).rejects.toThrow("403");

  expect(reported).toEqual([]);
});

describe("changing the signed-in user's picture", () => {
  const picture = "data:image/png;base64,bmV3";
  const saved: ProfilePictureDto = { ...current, id: 3, is_candidate: false, profile_picture: picture };
  const after: MeDto = { ...me, profile_picture: picture };

  beforeEach(() => {
    fake
      .on("PATCH", "/auth/me", after)
      .on("GET", `/images/profile-picture-history/${me.id}`, () => [saved, ...pictureHistory])
      .on("POST", `/images/set-candidate-picture/${saved.id}`, undefined);
  });

  it("saves it, then makes it the one generation starts from", async () => {
    expect(await changeMyPicture(picture)).toEqual(after);

    expect(fake.requests.slice(0, 3).map((r) => `${r.method} ${r.path}`)).toEqual([
      "PATCH /auth/me",
      `GET /images/profile-picture-history/${me.id}`,
      `POST /images/set-candidate-picture/${saved.id}`,
    ]);
    expect(fake.last("PATCH", "/auth/me")?.body).toEqual({ profile_picture: picture });
    expect(useAuthStore.getState().user).toEqual(after);
  });

  it("leaves a picture that already is the candidate alone", async () => {
    fake.on("GET", `/images/profile-picture-history/${me.id}`, () => [{ ...saved, is_candidate: true }]);

    await changeMyPicture(picture);

    expect(fake.last("POST", `/images/set-candidate-picture/${saved.id}`)).toBeUndefined();
  });

  it("keeps the saved picture when it cannot become the candidate", async () => {
    fake.on("POST", `/images/set-candidate-picture/${saved.id}`, () => {
      throw new Error("403");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await changeMyPicture(picture)).toEqual(after);
    expect(useAuthStore.getState().user).toEqual(after);
  });

  it("reports the profile change", async () => {
    await changeMyPicture(picture);

    expect(reported).toEqual([{ type: "profileChanged", userId: me.id }]);
  });
});

it("generating a picture refreshes the signed-in user from the backend and reports it", async () => {
  const after: MeDto = { ...me, profile_picture: `data:image/png;base64,${generatedPicture.image_base64}` };
  fake.on("POST", "/images/generate-profile-picture", generatedPicture).on("GET", "/auth/me", after);

  expect(await generateMyPicture(3)).toEqual(generatedPicture);

  expect(fake.last("POST", "/images/generate-profile-picture")?.body).toEqual({ level_id: 3 });
  expect(useAuthStore.getState().user).toEqual(after);
  expect(reported).toEqual([{ type: "profileChanged", userId: me.id }]);
});
