import { type MouseEvent, useEffect, useRef, useState } from "react";
import { ArrowLeftOutlined, PictureOutlined, PlayCircleOutlined } from "@ant-design/icons";
import { Button, Card, Flex } from "antd";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { useGetMyRecap } from "../../../api/generated/endpoints/sessions/sessions";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";
import { LoadingPage } from "../../../shared/Loading/Loading";
import { chaptersOf } from "./chapters";
import { EveningText } from "./EveningText";
import { cameFromRecap } from "./openedFrom";
import { PersonalImageDialog } from "./PersonalImageDialog";
import { Story } from "./Story";
import styles from "./PersonalRecapView.module.css";

/** What a session came to for whoever is signed in: a story, or the same as text. */
export function PersonalRecapView() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const opened: unknown = useLocation().state;
    const { sessionKey = "" } = useParams<{ sessionKey: string }>();
    const { data: recap, isLoading } = useGetMyRecap({ session_key: sessionKey }, { swr: { enabled: !!sessionKey, onErrorRetry } });
    const [asText, setAsText] = useState(false);
    const [cameBack, setCameBack] = useState<{ detail: number } | null>(null);
    const [imageOpen, setImageOpen] = useState(false);
    const storyRef = useRef<HTMLButtonElement>(null);
    // A second click before the page is gone would go back by two.
    const leavingRef = useRef(false);

    // The button that led to the text is gone then, and the focus with it.
    useEffect(() => {
        if (asText) storyRef.current?.focus();
    }, [asText]);

    // Either way the recap is in the history once and the story not at all.
    const close = () => {
        if (leavingRef.current) return;
        leavingRef.current = true;
        void (cameFromRecap(opened) ? navigate(-1) : navigate(`/recap/${sessionKey}`, { replace: true }));
    };
    const showStory = ({ detail }: MouseEvent) => {
        setCameBack({ detail });
        setAsText(false);
    };
    const back = <Button icon={<ArrowLeftOutlined />} onClick={close}>{t("myRecap.close")}</Button>;

    if (isLoading) return <LoadingPage />;
    // A refetch that failed keeps what was there.
    if (!recap) {
        return (
            <div className={styles.page}>
                <Card>
                    <p>{t("session.sessionNotFound")}</p>
                    <Button icon={<ArrowLeftOutlined />} onClick={() => void navigate("/")}>{t("session.backToSessions")}</Button>
                </Card>
            </div>
        );
    }

    const chapters = chaptersOf(recap);
    if (chapters.length === 0) {
        return <div className={styles.page}><Card><EmptyState icon={<PanIcon />} title={t("myRecap.nothing")} action={back} /></Card></div>;
    }

    const text = <EveningText recap={recap} chapters={chapters} />;
    return (
        <>
            {asText ? (
                <div className={styles.page}>
                    <Flex wrap="wrap" gap={8}>
                        <Button ref={storyRef} icon={<PlayCircleOutlined />} onClick={showStory}>{t("myRecap.showStory")}</Button>
                        <Button icon={<PictureOutlined />} onClick={() => setImageOpen(true)}>{t("myRecap.image")}</Button>
                        {back}
                    </Flex>
                    <article className={styles.text}>{text}</article>
                </div>
            ) : (
                <>
                    <Story recap={recap} chapters={chapters} covered={imageOpen} cameBack={cameBack} onShowAll={() => setAsText(true)} onImage={() => setImageOpen(true)} onClose={close} />
                    <article className={styles.unseen}>{text}</article>
                </>
            )}
            <PersonalImageDialog recap={recap} open={imageOpen} onClose={() => setImageOpen(false)} />
        </>
    );
}
