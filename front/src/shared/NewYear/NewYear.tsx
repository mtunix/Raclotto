import { useEffect, useRef, useState } from "react";
import { Button } from "antd";
import { CloseOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { onServerClockAhead, steadyServerNow } from "../../lib/api/serverClock";
import { type ConfettiBit, PaperConfetti } from "../PaperConfetti/PaperConfetti";
import { clockText, LEAD, newYearAt, type NewYearMoment } from "./newYearAt";
import "./NewYear.css";

/** A `setTimeout` with more fires at once. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** The greeting this page began last, and when by `performance.now()`: the dashboard and the other pages each have a view of it. */
let begun: { year: number; at: number } | null = null;

/** A view's part in a greeting: whether it was the first to show it, which tells the screen readers, and how old it was by then. */
interface Greeting {
    year: number;
    isFirst: boolean;
    age: number;
}

function joinGreeting(year: number): Greeting {
    const now = performance.now();
    if (begun?.year === year) return { year, isFirst: false, age: now - begun.at };
    begun = { year, at: now };
    return { year, isFirst: true, age: 0 };
}

/** What to show of the new year now, by the server's clock. It sleeps until the countdown begins and ticks only in it. */
function useNewYear(leadSeconds: number): { moment: NewYearMoment | null; greeting: Greeting | null } {
    const [moment, setMoment] = useState<NewYearMoment | null>(null);
    const [greeting, setGreeting] = useState<Greeting | null>(null);
    const greetingRef = useRef<Greeting | null>(null);
    useEffect(() => {
        const look = () => {
            const { moment: next, changesIn } = newYearAt(steadyServerNow(), leadSeconds);
            setMoment(next);
            if (next?.secondsLeft === 0 && greetingRef.current?.year !== next.year) {
                greetingRef.current = joinGreeting(next.year);
                setGreeting(greetingRef.current);
            }
            wakeIn(changesIn);
        };
        let timer: number | undefined;
        const wakeIn = (ms: number) => {
            window.clearTimeout(timer);
            timer = window.setTimeout(look, Math.min(Math.ceil(ms), LONGEST_TIMER_MS));
        };
        wakeIn(0);
        // A phone that slept through the beginning has a timer that is late, and a clock that the next answer puts right.
        document.addEventListener("visibilitychange", look);
        const stop = onServerClockAhead(() => wakeIn(0));
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", look);
            stop();
        };
    }, [leadSeconds]);
    return { moment, greeting };
}

const HIDDEN_KEY = "new_year_hidden";
// For when storage is unavailable (private windows) or full.
let hiddenHere = 0;

/** The new year hidden last; 0 if none was. */
function hiddenYear(): number {
    try {
        return Math.max(Number(localStorage.getItem(HIDDEN_KEY)) || 0, hiddenHere);
    } catch {
        return hiddenHere;
    }
}

function rememberHidden(year: number) {
    try {
        localStorage.setItem(HIDDEN_KEY, String(year));
    } catch {
        hiddenHere = year;
    }
}

/** Always the same number from 0 to 1 for `seed`, without a pattern among neighbours. */
const scattered = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;

/** Thrown from behind the card in four goes, over all of the screen but its lowest part, where a phone has its buttons. */
const BITS = Array.from({ length: 72 }, (_, i): ConfettiBit => {
    // One in each of 9 by 8 fields, so that none stays empty.
    const [across, down] = [2 + ((i % 9) + scattered(i + 1)) * 10.6, 12 + (Math.floor(i / 9) + scattered(i + 101)) * 7.5];
    return {
        left: `${across}%`,
        top: `${down}%`,
        fromX: `calc(${50 - across}vw + ${scattered(i + 201) * 120 - 60}px)`,
        fromY: `calc(var(--top) + 24px - ${down}vh)`,
        high: `${24 + scattered(i + 301) * 40}px`,
        after: `${Math.floor(scattered(i + 401) * 4) * 1.6}s`,
    };
});

/**
 * The last seconds of the year, and then a greeting with confetti, over the page of an active session: on the
 * `bigScreen` the last fifteen minutes. It lets every tap through but those on its close button, which hides it for this
 * New Year; not `dismissable` it has none, and shows whatever was hidden in this browser. Render it inside what fills the screen in fullscreen, where nothing else shows.
 */
export function NewYear({ bigScreen = false, dismissable = true }: { bigScreen?: boolean; dismissable?: boolean }) {
    const { t } = useTranslation();
    const { moment, greeting } = useNewYear(bigScreen ? LEAD.bigScreen : LEAD.elsewhere);
    const [hidden, setHidden] = useState(hiddenYear);
    const shown = moment && !(dismissable && moment.year === hidden) ? moment : null;
    const phase = !shown ? null : shown.secondsLeft === 0 ? "greeting" : shown.secondsLeft <= LEAD.elsewhere ? "seconds" : "minutes";

    const hide = (year: number) => {
        rememberHidden(year);
        setHidden(year);
    };

    return (
        <>
            {/* Always there: a live region announces only what changes inside it. */}
            <div aria-live="polite" className="new-year-announced">
                {shown && phase === "greeting" && greeting?.isFirst && t("newYear.announced", { year: String(shown.year) })}
            </div>
            {shown && (
                <div className={bigScreen ? "new-year new-year-big" : "new-year"} data-phase={phase}>
                    {phase === "greeting" && <PaperConfetti className="new-year-confetti" bits={BITS} age={greeting?.age} />}
                    <div className="new-year-card">
                        {phase === "greeting" ? (
                            <span className="new-year-text" aria-hidden>
                                <strong className="new-year-leaf">{shown.year}</strong>
                                {t("newYear.greeting")}
                            </span>
                        ) : (
                            <span className="new-year-text" role="timer">
                                {t("newYear.untilMidnight")}
                                <strong className="new-year-leaf">{clockText(shown.secondsLeft)}</strong>
                            </span>
                        )}
                        {dismissable && (
                            <Button
                                type="text"
                                icon={<CloseOutlined />}
                                aria-label={t("newYear.hide")}
                                onClick={() => hide(shown.year)}
                                className="new-year-hide"
                            />
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
