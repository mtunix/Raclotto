import {Flex, Select, Typography} from 'antd';
import {useTranslation} from "react-i18next";
import type {ListPansDirection, ListPansSort} from "../../../api/generated/model";
import "./HistoryView.css";

const {Text} = Typography;

interface SortingControlsProps {
    sortField: ListPansSort;
    sortDirection: ListPansDirection;
    onSortFieldChange: (field: ListPansSort) => void;
    onSortDirectionChange: (direction: ListPansDirection) => void;
}

export function SortingControls({
    sortField,
    sortDirection,
    onSortFieldChange,
    onSortDirectionChange
}: SortingControlsProps) {
    const {t} = useTranslation();

    return (
        <Flex align="center" gap={8} wrap className="history-controls">
            <Text type="secondary" className="history-controls-label">
                {t("history.sortBy")}
            </Text>
            <Select
                value={sortField}
                onChange={onSortFieldChange}
                className="history-sort-field"
                options={[
                    { value: "time", label: t("history.time") },
                    { value: "rating", label: t("history.rating") },
                    { value: "counts", label: t("history.ingredientCounts") },
                ]}
            />
            <Select
                value={sortDirection}
                onChange={onSortDirectionChange}
                className="history-sort-direction"
                options={[
                    { value: "desc", label: t("history.descending") },
                    { value: "asc", label: t("history.ascending") },
                ]}
            />
        </Flex>
    );
}
