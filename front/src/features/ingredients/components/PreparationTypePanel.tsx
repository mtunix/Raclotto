import { useState } from "react";
import { Alert, Button, Flex, Input, Typography } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { PrepTypeDto } from "../../../api/generated/model";
import { useChange } from "../../../lib/api/useChange";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import { namesake } from "../../../model/names";
import { ConfirmDeleteButton } from "../../../shared/ConfirmDeleteButton";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";
import { ItemList, ItemRow } from "../../../shared/ItemList/ItemList";
import { LoadingBlock } from "../../../shared/Loading/Loading";
import { isDefaultPreparationType, preparationTypes } from "../preparationTypes";

interface PreparationTypePanelProps {
    sessionKey: string;
    prepTypes: PrepTypeDto[];
    /** Those of them the kitchen's search leaves. */
    shown: PrepTypeDto[];
    loading: boolean;
    /** The name being typed, which outlives the panel; null while none is. */
    name: string | null;
    onName: (name: string | null) => void;
}

/** The session's preparation types and the defaults, with a line to add one. */
export function PreparationTypePanel({ sessionKey, prepTypes, shown, loading, name, onName }: PreparationTypePanelProps) {
    const { t } = useTranslation();
    const { run } = useChange();
    // Only the button gives the field the keyboard; one that comes back with the panel would take it from the search.
    const [asked, setAsked] = useState(false);
    const there = namesake(name ?? "", prepTypes);

    const add = () => {
        if (!name?.trim()) return;
        void run(() => preparationTypes.add(sessionKey, name).then(() => onName(null)), {
            failed: t("ingredient.preparationTypeAddFailed"),
        });
    };

    const remove = (type: PrepTypeDto) => {
        void run(() => preparationTypes.remove(sessionKey, type), {
            failed: t("ingredient.deleteFailed"),
            succeeded: t("ingredient.preparationTypeDeleted"),
        });
    };

    return (
        <>
            {name === null && (
                <Button type="dashed" size="large" icon={<PlusOutlined />} onClick={() => { setAsked(true); onName(""); }} block className="mb-16 kitchen-adding">
                    {t("ingredient.addPreparationType")}
                </Button>
            )}
            {loading ? (
                <LoadingBlock rows={4} />
            ) : shown.length === 0 ? (
                <EmptyState compact icon={<PanIcon />} title={prepTypes.length === 0 ? t("ingredient.noPrepTypes") : t("kitchen.noMatchHere")} />
            ) : (
                <ItemList
                    items={shown}
                    rowKey={(prepType) => prepType.id}
                    renderItem={(prepType) => (
                        <ItemRow
                            className={isDefaultPreparationType(prepType) ? "kitchen-prep-type kitchen-prep-type-default" : "kitchen-prep-type"}
                        >
                            <div className="kitchen-prep-type-content">
                                <span className="kitchen-prep-type-name">
                                    {prepType.name}
                                    {isDefaultPreparationType(prepType) && (
                                        <Typography.Text type="secondary" className="kitchen-prep-type-default-note">
                                            ({t("ingredient.default")})
                                        </Typography.Text>
                                    )}
                                </span>
                                {!isDefaultPreparationType(prepType) && (
                                    <ConfirmDeleteButton
                                        onConfirm={() => remove(prepType)}
                                        label={t("ingredient.deletePreparationType")}
                                        danger={true}
                                    />
                                )}
                            </div>
                        </ItemRow>
                    )}
                />
            )}
            {name !== null && (
                <div className="kitchen-prep-type-new kitchen-adding">
                    <Input
                        size="large"
                        placeholder={t("ingredient.preparationTypeName")}
                        aria-label={t("ingredient.preparationTypeName")}
                        maxLength={MAX_NAME_LENGTH}
                        value={name}
                        onChange={(e) => onName(e.target.value)}
                        onPressEnter={add}
                        onKeyDown={(e) => { if (e.key === "Escape") onName(null); }}
                        // eslint-disable-next-line jsx-a11y-x/no-autofocus -- the field appears because the user asked to add a type
                        autoFocus={asked}
                    />
                    <div role="status">
                        {there && <Alert type="warning" showIcon role="presentation" title={t("kitchen.preparationTypeThere", { name: there.name })} />}
                    </div>
                    <Flex justify="flex-end" gap={8}>
                        <Button onClick={() => onName(null)}>{t("common.cancel")}</Button>
                        <Button type="primary" onClick={add} disabled={!name.trim()}>
                            {t("common.save")}
                        </Button>
                    </Flex>
                </div>
            )}
        </>
    );
}
