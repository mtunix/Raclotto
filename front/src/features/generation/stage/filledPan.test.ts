import { ingredientsForUser } from "../../../lib/api/__fixtures__/backendResponses";
import { filledPan } from "./filledPan";
import { GOLDEN_PAN, PAN } from "./panArt";

const fillsOf = (drawing: ReturnType<typeof PAN>) => drawing.map(({ fill }) => fill);

it.each([["golden", true, GOLDEN_PAN], ["plain", false, PAN]] as const)("lays the ingredients into a %s pan", (_, golden, pan) => {
    expect(fillsOf(GOLDEN_PAN())).not.toEqual(fillsOf(PAN()));
    const drawing = filledPan(ingredientsForUser.slice(0, 2), golden);
    expect(fillsOf(drawing).slice(0, pan().length)).toEqual(fillsOf(pan()));
    expect(drawing.length).toBeGreaterThan(pan().length);
});
