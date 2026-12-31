import { Fragment } from "react";
import { softHyphenated } from "../../shared/softHyphens";
import styles from "./BrokenName.module.css";

/** A name for a narrow cell: a word goes on a line of its own before it is hyphenated, which soft hyphens alone wouldn't do. */
export function BrokenName({ name }: { name: string }) {
    return name.split(/\s+/).map((word, index) => (
        // eslint-disable-next-line @eslint-react/no-array-index-key -- a word is its place in the name
        <Fragment key={index}>{index > 0 && " "}<span className={styles.word}>{softHyphenated(word)}</span></Fragment>
    ));
}
