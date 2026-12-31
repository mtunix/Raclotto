import { useEffect, useRef, useState } from "react";
import { Button, Modal, Segmented } from "antd";
import { useTranslation } from "react-i18next";
import type { ImportedIngredient, IngredientForUserDto, IngredientType } from "../../../api/generated/model";
import { useChange } from "../../../lib/api/useChange";
import { ingredientCatalog } from "../ingredientCatalog";
import { ingredientsNamed, isChosen, MAX_LISTED, readNameList } from "../nameList";
import { starterGroups, starterIngredient, type StarterKey } from "../starterList";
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

/**
 * Adds many ingredients in one request, so all of them or none. They arrive unchecked, and it ends with the offer to
 * review them.
 */
export function AddSeveralModal({ ingredients, sessionKey, source: initialSource, type, onClose, onReview }: AddSeveralModalProps) {
    const { t } = useTranslation();
    const { pending, run } = useChange();
    const [source, setSource] = useState(initialSource);
    const [picked, setPicked] = useState<ReadonlySet<StarterKey>>(() => new Set());
    const [draft, setDraft] = useState<NameListDraft>(() => ({ text: "", type, category: null, choices: new Map() }));
    const [added, setAdded] = useState<number[] | null>(null);

    const groups = starterGroups(ingredients);
    const listed = readNameList(draft.text, ingredients);
    const starters = groups.flatMap((group) => group.starters).filter(({ key }) => picked.has(key));
    const names = listed.filter((line) => isChosen(line, draft.choices));
    const count = source === "suggestions" ? starters.length : names.length;
    const ready = count > 0 && (source === "suggestions" || (draft.category !== null && listed.length <= MAX_LISTED));

    const pick = (keys: StarterKey[], on: boolean) =>
        setPicked((before) => new Set(on ? [...before, ...keys] : [...before].filter((key) => !keys.includes(key))));

    const chosen = (): ImportedIngredient[] => {
        if (source === "suggestions") return starters.map((starter) => starterIngredient(starter, t(`starter.${starter.key}`)));
        return draft.category === null ? [] : ingredientsNamed(names, draft.type, draft.category);
    };

    const add = () => {
        const send = () =>
            ingredientCatalog.import(sessionKey, chosen()).then((result) => setAdded(result.ingredients.map(({ id }) => id)));
        void run(send, { failed: t("kitchen.addFailed") });
    };

    // The review goes by the kitchen's list, which is fetched again after the import.
    const arrived = added !== null && ingredients.some(({ id }) => added.includes(id));
    const footer = added ? (
        <>
            <Button onClick={onClose}>{t("kitchen.later")}</Button>
            <Button type="primary" loading={!arrived} onClick={onReview}>
                {t("kitchen.checkNow")}
            </Button>
        </>
    ) : (
        <>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <Button type="primary" loading={pending} disabled={!ready} onClick={add}>
                {count > 0 ? t("kitchen.addCount", { count }) : t("kitchen.add")}
            </Button>
        </>
    );

    return (
        <Modal
            open
            title={t("kitchen.severalTitle")}
            onCancel={onClose}
            // A tap beside the dialog would throw away what was typed or ticked.
            mask={{ closable: added !== null || (picked.size === 0 && draft.text.trim() === "") }}
            width={760}
            classNames={{ wrapper: "add-several-scroll", footer: "add-several-footer" }}
            footer={footer}
        >
            {added ? (
                <Added count={added.length} />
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
                        <StarterPicker groups={groups} picked={picked} onPick={pick} />
                    ) : (
                        <NameListForm draft={draft} listed={listed} onChange={(changes) => setDraft((before) => ({ ...before, ...changes }))} />
                    )}
                </div>
            )}
        </Modal>
    );
}

function Added({ count }: { count: number }) {
    const { t } = useTranslation();
    const textRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // The button that had the keyboard is gone; this also reads the outcome to a screen reader.
        textRef.current?.focus();
    }, []);

    return (
        <div ref={textRef} tabIndex={-1} className="add-several-done">
            <p className="add-several-done-title">{t("kitchen.added", { count })}</p>
            <p>{t("kitchen.addedHint")}</p>
        </div>
    );
}
