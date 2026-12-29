import type { Scene } from "../scene";
import { arcade } from "./arcade";
import { avalanche } from "./avalanche";
import { factory } from "./belt";
import { cards } from "./cards";
import { cat } from "./cat";
import { crane } from "./claw";
import { cloche } from "./cloche";
import { dice } from "./dice";
import { disco } from "./disco";
import { dragon } from "./dragon";
import { drum } from "./drum";
import { fondue } from "./fondue";
import { juggle } from "./juggle";
import { kraken } from "./kraken";
import { melt } from "./melt";
import { pinata } from "./pinata";
import { pinball } from "./pinball";
import { race } from "./race";
import { rocket } from "./rocket";
import { scratch } from "./scratch";
import { seesaw } from "./seesaw";
import { spotlight } from "./spotlight";
import { toaster } from "./toaster";
import { tsunami } from "./tsunami";
import { ufo } from "./ufo";
import { wheel } from "./wheel";
import { whirl } from "./whirl";
import { wok } from "./wok";

/** What the director has to choose from. */
export interface Programme {
  /** On from the first roll. */
  openers: readonly Scene[];
  /** Each kept back until the evening's roll of that number, so later rolls still bring something new. */
  premieres: readonly { from: number; scene: Scene }[];
  /** The rare ones. */
  surprises: readonly Scene[];
}

export const PROGRAMME: Programme = {
  openers: [dice, drum, crane, pinata, juggle, melt, wheel, race, cards, toaster, cloche],
  premieres: [
    { from: 6, scene: rocket },
    { from: 8, scene: fondue },
    { from: 10, scene: pinball },
    { from: 11, scene: avalanche },
    { from: 13, scene: seesaw },
    { from: 15, scene: wok },
    { from: 16, scene: whirl },
    { from: 18, scene: scratch },
    { from: 19, scene: factory },
    { from: 21, scene: spotlight },
  ],
  surprises: [kraken, ufo, cat, tsunami, arcade, dragon, disco],
};

export const SCENES: readonly Scene[] = [
  ...PROGRAMME.openers,
  ...PROGRAMME.premieres.map(({ scene }) => scene),
  ...PROGRAMME.surprises,
];
