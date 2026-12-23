import { useEffect, useRef } from "react";
import { Button, Modal, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { IngredientType, type IngredientForUserDto } from "../../../api/generated/model";
import { ALLERGENS, isAllergen } from "../../../model/diet";
import { TagChipGroup } from "../../../shared/TagChipGroup";
import { useAllergenReview } from "../allergenReview";
import { changedText } from "../changedText";
import "./AllergenReviewModal.css";

const allergenOptions = ALLERGENS.map((name) => ({ name, key: `tags.${name}` }));

function IngredientHeading({ ingredient, left }: { ingredient: IngredientForUserDto; left: number }) {
    const { t } = useTranslation();
    const headingRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        // Says the next ingredient to a screen reader, and takes the keyboard off the button that checked the last one.
        headingRef.current?.focus();
    }, []);

    return (
        <>
            <Typography.Text type="secondary">{t("ingredient.reviewLeft", { count: left })}</Typography.Text>
            <h3 ref={headingRef} tabIndex={-1} className="allergen-review-name">
                {ingredient.name}
            </h3>
            <Typography.Text type="secondary">
                {ingredient.type === IngredientType.SAUCE ? t("ingredient.sauce") : t("ingredient.fill")}
            </Typography.Text>
        </>
    );
}

interface AllergenReviewModalProps {
    ingredients: IngredientForUserDto[];
    sessionKey: string;
    onClose: () => void;
}

/** Goes through what nobody has checked, one ingredient at a time; there is no way to check them all at once. */
export function AllergenReviewModal({ ingredients, sessionKey, onClose }: AllergenReviewModalProps) {
    const { t } = useTranslation();
    const review = useAllergenReview(ingredients, sessionKey, onClose);
    const { current, notice, state } = review;
    const chipsRef = useRef<HTMLDivElement>(null);
    const statusRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // The button that had the keyboard may be gone or out of action by now; a chip never is.
        const done = state === "";
        if ((done || notice) && !chipsRef.current?.contains(document.activeElement)) statusRef.current?.focus();
    }, [notice, state]);

    const texts = {
        settled: t("ingredient.reviewSettled"),
        gone: t("ingredient.reviewGone"),
        changed: changedText(review.marked, t),
    };
    const status = current ? notice && texts[notice] : t("ingredient.reviewDone");
    const over = notice === "settled" || notice === "gone";

    return (
        <Modal open title={t("ingredient.reviewTitle")} onCancel={review.close} footer={null}>
            {current && (
                <div className="allergen-review-intro">
                    <p>{t("ingredient.reviewIntro")}</p>
                    <p>{t("ingredient.unlistedAllergens")}</p>
                </div>
            )}
            <div className="allergen-review">
                {current && (
                    <>
                        <IngredientHeading key={current.id} ingredient={current} left={review.left} />
                        <div ref={chipsRef} role="group" aria-label={t("ingredient.contains")} className="allergen-review-chips">
                            <span aria-hidden className="allergen-review-label">
                                {t("ingredient.contains")}
                            </span>
                            <TagChipGroup
                                options={allergenOptions}
                                values={review.allergens}
                                locked={review.locked}
                                onChange={(allergen, on) => {
                                    if (isAllergen(allergen)) review.tap(allergen, on);
                                }}
                                disabled={review.pending}
                            />
                            {review.locked.length > 0 && <Typography.Text type="secondary">{t("ingredient.eggStays")}</Typography.Text>}
                        </div>
                    </>
                )}
                {/* Below the chips, so none of them moves under a finger. */}
                <div
                    ref={statusRef}
                    role="status"
                    tabIndex={-1}
                    className={current && status ? "allergen-review-status allergen-review-notice" : "allergen-review-status"}
                >
                    {status}
                </div>
                <div className="allergen-review-actions">
                    {current ? (
                        <>
                            {!over && (
                                <Button key="skip" size="large" onClick={review.skip} disabled={review.pending}>
                                    {t("ingredient.reviewSkip")}
                                </Button>
                            )}
                            <Button
                                key="next"
                                type="primary"
                                size="large"
                                loading={review.pending}
                                disabled={!over && !review.readable}
                                onClick={over ? review.skip : review.check}
                            >
                                {over ? t("ingredient.reviewNext") : t("ingredient.checkedNext")}
                            </Button>
                        </>
                    ) : (
                        <Button key="close" type="primary" size="large" onClick={review.close}>
                            {t("common.close")}
                        </Button>
                    )}
                </div>
            </div>
        </Modal>
    );
}
