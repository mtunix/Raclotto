import { useRef } from "react";
import { Button, Input, type InputRef } from "antd";
import { CloseCircleFilled, SearchOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";

interface KitchenSearchProps {
    search: string;
    onSearch: (search: string) => void;
    /** How many things the search leaves. */
    matches: number;
}

export function KitchenSearch({ search, onSearch, matches }: KitchenSearchProps) {
    const { t } = useTranslation();
    const inputRef = useRef<InputRef>(null);
    const clear = () => {
        onSearch("");
        inputRef.current?.focus();
    };

    return (
        <div role="search" className="kitchen-search">
            <Input
                ref={inputRef}
                size="large"
                prefix={<SearchOutlined aria-hidden />}
                suffix={
                    search !== "" && (
                        <Button type="text" size="small" icon={<CloseCircleFilled aria-hidden />} aria-label={t("kitchen.clearSearch")} onClick={clear} className="kitchen-search-clear" />
                    )
                }
                placeholder={t("kitchen.search")}
                aria-label={t("kitchen.search")}
                enterKeyHint="search"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") onSearch(""); }}
            />
            <div role="status" className="kitchen-search-status">
                {search.trim() !== "" && (matches > 0 ? t("kitchen.matches", { count: matches }) : t("kitchen.noMatch", { search: search.trim() }))}
            </div>
        </div>
    );
}
