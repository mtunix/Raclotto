import { type CSSProperties, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Flex, Tag } from "antd";
import { RiseOutlined, TrophyFilled } from "@ant-design/icons";
import { useAppStore } from "../../AppSlice";
import { useTranslation } from "react-i18next";
import type { LevelDto, RewardDto } from "../../api/generated/model";
import { formatNumber, useLanguage } from "../../lib/language";
import { achievementDescription, achievementTitle } from "../achievementText";
import { AchievementPoints } from "../AchievementTile/AchievementTile";
import { type Beat, type Filling, leavingBeat, xpNotificationBeats, type XpStage } from "./xpNotificationTimeline";
import "./XpNotification.css";

const NOTHING = { beats: [] as Beat[], endsAt: 0 };

/**
 * The XP a roll earned, the level it reached and the achievements it unlocked, one after another; a tap goes on to the next.
 * It gives way to the next roll until its result is closed, and then goes on with what it hadn't told yet.
 */
export function XpNotification() {
    const { t } = useTranslation();
    const xpNotification = useAppStore((state) => state.xpNotification);
    const hideXpNotification = useAppStore((state) => state.hideXpNotification);
    const givesWay = useAppStore((state) => state.roll !== "none");
    const { visible, reward, achievements } = xpNotification;
    const shown = visible && reward?.level ? reward : null;
    const { beats, endsAt } = shown ? xpNotificationBeats(shown, achievements) : NOTHING;
    // The place belongs to one notification, so a new one never starts at the last one's end.
    const [place, setPlace] = useState({ of: xpNotification, index: 0 });
    const index = place.of === xpNotification ? place.index : 0;
    const beat = beats.at(index);
    const next = beats.at(index + 1);
    const lasts = beat ? (next && index + 1 < beats.length ? next.at : endsAt) - beat.at : shown ? 0 : undefined;
    const last = index >= beats.length - 1;

    const [gaveWay, setGaveWay] = useState(givesWay);
    if (givesWay !== gaveWay) {
        setGaveWay(givesWay);
        // Plain XP is told at a glance; a level-up or an achievement cut off is told again.
        if (givesWay && beat?.page === "xp" && beat.stage === "gaining") {
            const nextPage = beats.findIndex(({ page }) => page === "achievement");
            setPlace({ of: xpNotification, index: nextPage === -1 ? beats.length : nextPage });
        }
    }

    useEffect(() => {
        if (lasts === undefined || givesWay) return;
        const timer = setTimeout(() => {
            if (last) hideXpNotification();
            else setPlace({ of: xpNotification, index: index + 1 });
        }, lasts);
        return () => clearTimeout(timer);
    }, [lasts, last, index, givesWay, xpNotification, hideXpNotification]);

    if (!shown || !beat || givesWay) return null;

    const celebrated = beat.page === "achievement" || beat.stage === "level-up-message" || beat.stage === "new-level-progress";
    // A stage fades in by being new; leaving, it stays the one it is.
    const page = beat.page === "xp" ? "xp" : `achievement-${beat.achievement.id}`;

    // In the body, so it lies above modals too.
    return createPortal(
        // antd's element, not a div: it carries the variables (`--ant-*`) that end at the app's root.
        <Flex className={celebrated ? "xp-notification xp-notification-golden" : "xp-notification"} role="status">
            <button
                type="button"
                className="xp-notification-card"
                onClick={() => setPlace({ of: xpNotification, index: leavingBeat(beats, index) })}
            >
                <span key={page} className="xp-notification-page" data-leaving={beat.leaving || undefined}>
                    {beat.page === "xp" ? (
                        <XpEarned reward={shown} stage={beat.stage} bar={beat.bar} />
                    ) : (
                        <>
                            <span className="xp-notification-icon" aria-hidden><TrophyFilled /></span>
                            <span className="xp-notification-text">
                                <span className="xp-notification-unlocked">{t("achievement.unlocked")}</span>
                                <strong className="xp-notification-title">{achievementTitle(beat.achievement, t)}</strong>
                                <span className="xp-notification-note">{achievementDescription(beat.achievement, t)}</span>
                            </span>
                            <AchievementPoints points={beat.achievement.value} />
                        </>
                    )}
                </span>
            </button>
        </Flex>,
        document.body,
    );
}

function XpEarned({ reward, stage, bar }: { reward: RewardDto; stage: XpStage; bar: Filling }) {
    const { t } = useTranslation();
    const language = useLanguage();
    const nameOf = (level: LevelDto | null) => level && t(level.name, { defaultValue: level.name });
    const levelName = nameOf(reward.level);
    const reached = stage === "level-up-message" || stage === "new-level-progress";
    const goal = stage === "filling-old-level" ? levelName : nameOf(reward.next_level);

    return (
        <span className="xp-notification-text">
            <span className="xp-notification-head">
                {reached && <RiseOutlined key="rise" className="xp-notification-rise" />}
                <strong className="xp-notification-title">
                    {reached ? t("level.leveledUp") : t("xpNotification.earned", { amount: formatNumber(reward.xp_gained, language) })}
                </strong>
                {stage !== "filling-old-level" && <Tag color="gold" className="xp-notification-level">{levelName}</Tag>}
            </span>
            {goal && (
                // Kept while the new level is announced, unseen, so its bar appears without a jump.
                <span className="xp-notification-progress" data-waiting={stage === "level-up-message" || undefined}>
                    <span className="xp-notification-goal">
                        <span>{t("xpNotification.progressTo", { level: goal })}</span>
                        <span>{formatNumber(bar.xpInLevel, language)} / {formatNumber(bar.xpNeeded, language)} XP</span>
                    </span>
                    <span className="xp-notification-bar" aria-hidden>
                        <span key={stage} style={{ "--from": `${bar.from}%`, "--to": `${bar.percent}%`, "--ms": `${bar.ms}ms` } as CSSProperties} />
                    </span>
                </span>
            )}
        </span>
    );
}
