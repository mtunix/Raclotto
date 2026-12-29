/** For what no picture is known of. Nothing here may look like food: a wrapped parcel says that somebody brought something, a pot with its lid on that something is in it. */
import type { Drawing } from "../drawing";
import { cut, flat, once, oval, pen, pin, put, tape, thread } from "../shapes";

const bow = (x: number, y: number, ribbon: string, dark: string): Drawing => put([
    cut("0,0! -14,-14 -26,-10 -22,4!", ribbon, { lift: 1.6 }),
    cut("0,0! 12,-16 25,-15 23,0!", ribbon, { lift: 1.6 }),
    cut("-2,2! -15,16! -8,18! 3,4!", dark, { lift: 1 }),
    cut("1,2! 12,18! 18,13! 5,1!", dark, { lift: 1 }),
    cut("-6,-5! 5,-6! 6,5! -5,6!", ribbon, { lift: 1 }),
], x, y);

/** Parcels: a box in kraft paper, a present, something flat in squared paper, a bag with its top folded over. */
export const neutralFills: readonly (() => Drawing)[] = [
    once(() => put([
        cut("-44,-14! -20,-34! 44,-28! 44,18! 20,40! -42,34!", "#A8703E"),
        cut("-44,-14! -20,-34! 44,-28! 20,-8!", "#D9A66C", { lift: 0.4 }),
        cut("-44,-14! 20,-8! 20,40! -42,34!", "#C98D50", { paper: "card", lift: 0.4 }),
        thread("-14,38 -15,-11 10,-31", 2.6, "#F4E9D3", 1),
        thread("-43,11 20,16 44,-6", 2.6, "#F4E9D3", 1),
        cut("26,-4! 46,-12! 52,-4! 47,6! 28,12!", "#F4E9D3", { lift: 1.8, holes: oval(45, -4, 1.8) }),
    ], 49, 48, 0.98)),
    once(() => put([
        cut("-36,-10! 36,-13! 34,42! -33,44!", "#5E848E"),
        cut("-36,-10! 18,-12! 18,43! -33,44!", "#7FA3AC", { lift: 0.4 }),
        cut("-41,-24! 41,-28! 42,-10! -40,-6!", "#A9C2C7", { lift: 1.4 }),
        cut("-9,-26! 5,-27! 6,43! -7,44!", "#F4E9D3", { lift: 0.8 }),
        ...bow(-2, -26, "#F4E9D3", "#DDCFAE"),
    ], 50, 51, 0.98, -4)),
    once(() => put([
        cut("-44,-28! 42,-34! 46,28! -40,35!", "#D9D0BA"),
        cut("-44,-28! 42,-34! 45,18! -42,25!", "#F6F1E1", { paper: "squared", lift: 0.4 }),
        cut("-44,-28! 0,6! 42,-34!", "#EAE3CF", { paper: "squared", turn: 40, lift: 1.4 }),
        ...tape(0, 2, 84, 34, "#D9A3A0"),
        pen("14,16 20,11 25,17 31,12", 2.2, "#4F6C8C"),
    ], 50, 50, 1)),
    once(() => put([
        cut("-30,-30! 28,-32! 36,42! -35,45!", "#7E6A8E"),
        cut("-30,-30! 10,-31! 16,43! -35,45!", "#9A86A8", { lift: 0.4 }),
        cut("-34,-46! 32,-49! 30,-24! -32,-20!", "#B4A3BF", { lift: 1.6 }),
        ...pin(-2, -33, 4.6),
        cut("-16,0! 13,-2! 14,20! -15,23!", "#F4E9D3", { lift: 1 }),
        pen("-8,10 -3,6 1,12 6,7", 2.2, "#7E6A8E"),
    ], 50, 51, 0.98, 4)),
];

interface Glaze {
    fill: string;
    shade: string;
    light: string;
}
const NIGHT: Glaze = { fill: "#4F6480", shade: "#2F3E55", light: "#F4E9D3" };
const VIOLET: Glaze = { fill: "#9A86A8", shade: "#7E6A8E", light: "#D9CDE0" };
const IVORY: Glaze = { fill: "#F4E9D3", shade: "#D3C6A6", light: "#7FA3AC" };
const TEAL: Glaze = { fill: "#6FA09C", shade: "#4B7A78", light: "#D3E3DC" };

/** Pots with their lids on: a wide one, a crock, a sugar pot with two ears, a flask. */
export const neutralSauces: readonly (() => Drawing)[] = [
    once(() => put([
        ...[-1, 1].map((side) => cut(`${side * 36},-4! ${side * 52},-7 ${side * 54},8 ${side * 36},12!`, NIGHT.shade, { holes: oval(side * 44, 3, 4, 3.4) })),
        cut("-41,-12! 41,-14! 38,26 26,38! -26,39! -38,27", NIGHT.shade, { lift: 1 }),
        cut("-41,-12! 28,-13! 26,24 16,34! -25,36! -36,25", NIGHT.fill, { lift: 0.4 }),
        cut("-45,-12! -34,-28 -8,-34 10,-34 35,-29 45,-14!", NIGHT.fill, { lift: 1.8 }),
        cut("-46,-15! 46,-17! 45,-9! -45,-7!", NIGHT.shade, { lift: 0.8 }),
        cut(oval(0, -39, 9, 7), NIGHT.light, { lift: 1.4 }),
        pen("-30,2 -28,18", 3, "#8FA5C4"),
    ], 50, 50, 0.9)),
    once(() => put([
        cut("-32,-18! 32,-20! 39,4 34,42! -33,44! -39,6", VIOLET.shade),
        cut("-32,-18! 22,-19! 27,4 22,41! -33,44! -39,6", VIOLET.fill, { lift: 0.4 }),
        cut("-36,-34! 35,-37! 37,-18! -37,-15!", "#C98D50", { paper: "wood", turn: 90, lift: 1.6 }),
        cut("-8,-48! 8,-49! 9,-35! -8,-34!", "#A8703E", { lift: 0.8 }),
        cut("-38,8! 38,5! 38,18! -38,22!", VIOLET.light, { lift: 0.5 }),
    ], 50, 51, 0.98)),
    once(() => put([
        ...[-1, 1].map((side) => cut(`${side * 30},-10! ${side * 50},-16 ${side * 54},4 ${side * 34},14!`, IVORY.shade, { holes: oval(side * 43, -2, 5, 6) })),
        cut("-28,-18! 28,-19! 40,6 30,30 20,40! -20,41! -31,30 -40,6", IVORY.shade, { lift: 1 }),
        cut("-28,-18! 18,-19! 27,6 19,28 10,38! -20,39! -30,28 -38,6", IVORY.fill, { lift: 0.4 }),
        cut("-39,4! -26,12! -13,4! 0,12! 13,3! 26,11! 39,2! 37,14! 26,20! 13,12! 0,21! -13,13! -26,21! -38,14!", IVORY.light, { lift: 0.5 }),
        cut("-32,-18! -20,-34 0,-38 20,-35 32,-20!", IVORY.fill, { lift: 1.6 }),
        cut(oval(0, -42, 7, 6), IVORY.light, { lift: 1.2 }),
    ], 50, 51, 0.9)),
    once(() => put([
        cut("-15,-30! 15,-31! 17,-14 34,8 34,30 18,45! -18,46! -34,31 -34,8 -17,-14", TEAL.shade),
        cut("-15,-30! 8,-31! 9,-13 24,8 23,29 10,43! -18,45! -33,30 -32,8 -16,-14", TEAL.fill, { lift: 0.4 }),
        cut("-12,-50! 12,-51! 17,-30! -17,-28!", "#C98D50", { lift: 1.4 }),
        cut("-19,-31! 19,-33! 19,-25! -19,-23!", TEAL.light, { lift: 0.8 }),
        flat("M-24 14L-19 8L-14 14L-19 20ZM-5 14L0 8L5 14L0 20ZM12 13L17 7L22 13L17 19Z", TEAL.light),
        pen("-22,-1 -14,-10", 2.6, TEAL.light),
    ], 50, 51, 0.98)),
];
