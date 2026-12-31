import styles from "./BingoCard.module.css";

/** Slices of cheese as scissors leave them: an outline and its holes, on a square of 100. */
const SLICES = [
    "M7 13 38 5 71 8 94 11 97 46 91 90 58 96 24 93 5 88 3 47ZM80 17a6 6 0 1 0 .1 0ZM17 76a5 5 0 1 0 .1 0Z",
    "M10 7 52 4 90 9 95 38 97 86 66 93 31 97 8 91 5 60ZM15 14a5 5 0 1 0 .1 0ZM84 74a7 7 0 1 0 .1 0Z",
    "M4 10 33 7 63 4 95 12 93 55 97 89 72 97 36 92 6 95 8 51ZM87 20a4 4 0 1 0 .1 0ZM12 80a7 7 0 1 0 .1 0Z",
    "M8 9 44 6 92 5 96 41 90 72 94 93 49 95 12 97 3 70 7 36ZM14 17a6 6 0 1 0 .1 0ZM85 83a5 5 0 1 0 .1 0Z",
];

/** The mark of a cell: a slice of cheese stuck on it under the name, and a tick for whoever can't tell the colour. */
export function Stamp({ cell }: { cell: number }) {
    return (
        <>
            <svg className={styles.slice} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                <path d={SLICES[cell % SLICES.length]} fillRule="evenodd" />
            </svg>
            <svg className={styles.tick} viewBox="0 0 16 16" aria-hidden>
                <path d="M2.5 8.6c1.6 1.2 2.7 2.6 3.6 4.5C7.7 8.6 10.3 5 14 2.5" />
            </svg>
        </>
    );
}
