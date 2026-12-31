import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from "react";
import { Alert, Button, Modal, Segmented } from "antd";
import { useTranslation } from "react-i18next";
import type { ImportedIngredient, IngredientForUserDto, IngredientType } from "../../../api/generated/model";
import { type AddBlock, type AddNotice, useAddSeveral } from "../addSeveral";
import { ingredientsNamed, isChosen, MAX_LISTED, readNameList, withoutTicks } from "../nameList";
import { starterGroups, starterIngredient, type StarterKey } from "../starterList";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";
import { NameListForm, type NameListDraft } from "./NameListForm";
import { StarterPicker } from "./StarterPicker";
import "./AddSeveralModal.css";

/** Where the ingredients come from: ticked on the starter list, or named line by line. */
export type SeveralSource = "suggestions" | "names";

interface AddSeveralModalProps {
    ingredients: IngredientForUserDto[];
    sessionKey: string;
    source: SeveralSource;
    /** What a list of names is taken for at first. */
    type: IngredientType;
    onClose: () => void;
    onReview: () => void;
}

const NOTICES = {
    changed: "kitchen.changedMeanwhile",
    unclear: "kitchen.maybeArrived",
    earlier: "kitchen.earlierArrived",
} as const satisfies Record<AddNotice, string>;

const BLOCKS = {
    sending: ["kitchen.stillAdding"],
    sendingLong: ["kitchen.stillAdding", "kitchen.stillAddingLong"],
    reloading: ["kitchen.reloading"],
    noAnswer: ["kitchen.reloading", "kitchen.reloadNoAnswer"],
    failing: ["kitchen.reloading", "kitchen.reloadFailing"],
    refused: ["kitchen.reloadRefused"],
} as const satisfies Record<AddBlock, readonly string[]>;

/** What happened, then what the user waits for or what the kitchen fetched since means for their list. */
function said(notice: AddNotice | null, block: AddBlock | null) {
    const waiting = block ? BLOCKS[block] : notice && notice !== "changed" ? (["kitchen.notTwice"] as const) : [];
    return notice ? [NOTICES[notice], ...waiting] : waiting;
}

/**
 * Adds many ingredients in one request, so all of them or none. They arrive unchecked: whoever avoids an allergen hears
 * so, and is offered to review them at the end.
 */
export function AddSeveralModal({ ingredients, sessionKey, source: initialSource, type, onClose, onReview }: AddSeveralModalProps) {
    const { t } = useTranslation();
    const avoidsAllergen = useAvoidsAllergen();
    const statusId = useId();
    const [source, setSource] = useState(initialSource);
    const [picked, setPicked] = useState<ReadonlySet<StarterKey>>(() => new Set());
    const [draft, setDraft] = useState<NameListDraft>(() => ({ text: "", type, category: null, choices: new Map() }));

    const listed = readNameList(draft.text, ingredients);
    const startersFor = (kitchen: IngredientForUserDto[]) =>
        starterGroups(kitchen).flatMap(({ starters }) => starters.filter(({ key }) => picked.has(key)));
    const namesFor = (kitchen: IngredientForUserDto[]) => readNameList(draft.text, kitchen).filter((line) => isChosen(line, draft.choices));

    const choose = (kitchen: IngredientForUserDto[]): ImportedIngredient[] => {
        if (source === "suggestions") return startersFor(kitchen).map((starter) => starterIngredient(starter, t(`starter.${starter.key}`)));
        return draft.category === null ? [] : ingredientsNamed(namesFor(kitchen), draft.type, draft.category);
    };
    const { add, added, notice, block, pending } = useAddSeveral(sessionKey, ingredients, choose, () =>
        setDraft((before) => ({ ...before, choices: withoutTicks(before.choices) })),
    );

    const count = source === "suggestions" ? startersFor(ingredients).length : namesFor(ingredients).length;
    const ready = count > 0 && !block && (source === "suggestions" || (draft.category !== null && listed.length <= MAX_LISTED));
    // What a tap beside the dialog or Escape would throw away.
    const untouched = picked.size === 0 && draft.text.trim() === "";

    const pick = (keys: StarterKey[], on: boolean) =>
        setPicked((before) => new Set(on ? [...before, ...keys] : [...before].filter((key) => !keys.includes(key))));

    // The list keeps what gets the focus clear of the footer, whose height goes with the notice and the language.
    const [footerHeight, setFooterHeight] = useState<number>();
    const measureFooter = useCallback((status: HTMLDivElement) => {
        const footer = status.parentElement;
        if (!footer) return;
        const observer = new ResizeObserver(() => setFooterHeight(footer.offsetHeight));
        observer.observe(footer);
        return () => observer.disconnect();
    }, []);

    // The review goes by the kitchen's list, which is fetched again after the import.
    const arrived = added !== null && ingredients.some(({ id }) => added.includes(id));
    const footer = added && !avoidsAllergen ? (
        <Button type="primary" onClick={onClose}>{t("common.close")}</Button>
    ) : added ? (
        <>
            <Button onClick={onClose}>{t("kitchen.later")}</Button>
            <Button type="primary" loading={!arrived} onClick={onReview}>
                {t("kitchen.checkNow")}
            </Button>
        </>
    ) : (
        <>
            {/* Beside the button it is about, and so in view however far the list is scrolled. */}
            <div ref={measureFooter} role="status" id={statusId} className="add-several-status">
                {(notice ?? block) && (
                    <Alert type="warning" showIcon role="presentation" title={said(notice, block).map((key) => t(key)).join(" ")} />
                )}
            </div>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="primary" loading={pending} disabled={!ready} aria-describedby={statusId} onClick={add}>
                {count > 0 ? t("kitchen.addCount", { count }) : t("kitchen.add")}
            </Button>
        </>
    );

    return (
        <Modal
            open
            title={t("kitchen.severalTitle")}
            onCancel={onClose}
            mask={{ closable: added !== null || untouched }}
            keyboard={added !== null || untouched}
            width={760}
            styles={{ wrapper: { "--add-several-footer": `${footerHeight ?? 0}px` } as CSSProperties }}
            classNames={{ wrapper: "add-several-scroll", footer: "add-several-footer" }}
            footer={footer}
        >
            {added ? (
                <Added count={added.length} suggested={source === "suggestions"} />
            ) : (
                <div className="add-several">
                    <Segmented
                        block
                        value={source}
                        onChange={setSource}
                        options={[
                            { value: "suggestions", label: t("kitchen.suggestions") },
                            { value: "names", label: t("kitchen.ownList") },
                        ]}
                    />
                    {source === "suggestions" ? (
                        <StarterPicker kitchen={ingredients} sessionKey={sessionKey} picked={picked} onPick={pick} />
                    ) : (
                        <NameListForm draft={draft} listed={listed} onChange={(changes) => setDraft((before) => ({ ...before, ...changes }))} />
                    )}
                </div>
            )}
        </Modal>
    );
}

function Added({ count, suggested }: { count: number; suggested: boolean }) {
    const { t } = useTranslation();
    const avoidsAllergen = useAvoidsAllergen();
    const textRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // The button that had the keyboard is gone; this also reads the outcome to a screen reader.
        textRef.current?.focus();
    }, []);

    return (
        <div ref={textRef} tabIndex={-1} className="add-several-done">
            <p className="add-several-done-title">{t("kitchen.added", { count })}</p>
            {avoidsAllergen && <p>{suggested ? t("kitchen.addedSuggestionsHint") : t("kitchen.addedHint")}</p>}
        </div>
    );
}
