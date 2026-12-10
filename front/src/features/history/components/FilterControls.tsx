import type {Key, ReactNode} from "react";
import {Badge, Button, Checkbox, Flex, Popover, Space, Typography} from 'antd';
import {CloseOutlined, DownOutlined} from "@ant-design/icons";
import {useTranslation} from "react-i18next";
import type {ListPansIngredientCountItem} from "../../../api/generated/model";
import {formatNumber, useLanguage} from "../../../lib/language";
import "./HistoryView.css";

const {Text} = Typography;

interface FilterControlsProps {
    selectedUsers: number[];
    selectedRatings: number[];
    selectedIngredientCounts: ListPansIngredientCountItem[];
    uniqueUsers: Array<{ id: number; name: string }>;
    uniqueRatings: number[];
    uniqueIngredientRanges: ListPansIngredientCountItem[];
    onUsersChange: (users: number[]) => void;
    onRatingsChange: (ratings: number[]) => void;
    onIngredientCountsChange: (counts: ListPansIngredientCountItem[]) => void;
    onClearFilters: () => void;
}

interface FilterPopoverProps<T extends Key> {
    title: string;
    label: string;
    options: { value: T; label: ReactNode }[];
    selected: T[];
    onChange: (values: T[]) => void;
}

/** A button that opens the checkboxes of one filter, and counts how many are ticked. */
function FilterPopover<T extends Key>({title, label, options, selected, onChange}: FilterPopoverProps<T>) {
    return (
        <Popover
            title={title}
            trigger="click"
            content={
                <div className="history-filter-options">
                    <Checkbox.Group value={selected} onChange={onChange} className="full-width">
                        <Space orientation="vertical" size="small" className="full-width">
                            {options.map((option) => (
                                <Checkbox key={option.value} value={option.value}>
                                    {option.label}
                                </Checkbox>
                            ))}
                        </Space>
                    </Checkbox.Group>
                </div>
            }
        >
            <Button className={selected.length > 0 ? 'history-filter history-filter-active' : 'history-filter'}>
                {label}
                {selected.length > 0 ? <Badge count={selected.length} size="small" color="var(--ant-color-primary)" /> : <DownOutlined className="history-filter-caret" />}
            </Button>
        </Popover>
    );
}

export function FilterControls({
    selectedUsers,
    selectedRatings,
    selectedIngredientCounts,
    uniqueUsers,
    uniqueRatings,
    uniqueIngredientRanges,
    onUsersChange,
    onRatingsChange,
    onIngredientCountsChange,
    onClearFilters
}: FilterControlsProps) {
    const {t} = useTranslation();
    const language = useLanguage();

    return (
        <Flex align="center" gap={8} wrap className="history-controls">
            <Text type="secondary" className="history-controls-label">{t("history.filters")}</Text>
            <FilterPopover
                title={t("history.filterByUser")}
                label={t("history.users")}
                options={uniqueUsers.map((user) => ({value: user.id, label: user.name}))}
                selected={selectedUsers}
                onChange={onUsersChange}
            />
            <FilterPopover
                title={t("history.filterByRating")}
                label={t("history.rating")}
                options={uniqueRatings.map((rating) => ({value: rating, label: `${formatNumber(rating, language)} ${t("history.stars")}`}))}
                selected={selectedRatings}
                onChange={onRatingsChange}
            />
            <FilterPopover
                title={t("history.filterByIngredients")}
                label={t("history.ingredients")}
                options={uniqueIngredientRanges.map((range) => ({value: range, label: `${range} ${t("history.ingredients")}`}))}
                selected={selectedIngredientCounts}
                onChange={onIngredientCountsChange}
            />
            {(selectedUsers.length > 0 || selectedRatings.length > 0 || selectedIngredientCounts.length > 0) && (
                <Button type="text" icon={<CloseOutlined />} onClick={onClearFilters}>
                    {t("history.clearFilters")}
                </Button>
            )}
        </Flex>
    );
}
