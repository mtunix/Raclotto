import {useTranslation} from "react-i18next";
import {CheckOutlined, QuestionOutlined} from "@ant-design/icons";
import "./tagColors.css";
import "./TagChipGroup.css";

interface TagOption {
    name: string;
    key: string;
}

interface TagChipProps {
    option: TagOption;
    on: boolean;
    disabled: boolean;
    /** Neither on nor off yet, and what to call that. */
    unknown?: string;
    neutral?: boolean;
    onClick: () => void;
}

/** A toggle in the colour of the tag it stands for. */
function TagChip({option, on, disabled, unknown, neutral = false, onClick}: TagChipProps) {
    const { t } = useTranslation();
    return (
        <button
            type="button"
            className={`tag-chip${neutral ? "" : ` tag-color-${option.name}`}${on ? " tag-chip-on" : ""}${unknown ? " tag-chip-unknown" : ""}`}
            onClick={onClick}
            disabled={disabled}
            aria-pressed={on}
            aria-label={unknown ? `${t(option.key)}, ${unknown}` : undefined}
        >
            {on && <CheckOutlined className="tag-chip-check" aria-hidden />}
            {unknown && <QuestionOutlined className="tag-chip-check" aria-hidden />}
            {t(option.key)}
        </button>
    );
}

interface TagChipGroupProps {
    options: TagOption[];
    values: Record<string, boolean | undefined>;
    onChange: (optionName: string, checked: boolean) => void;
    disabled?: boolean;
    /** What a tag without a value is called; left out where every tag has one. */
    unknown?: (optionName: string) => string;
    /** Tags that can't be changed here. */
    locked?: readonly string[];
    /** Without the tags' colours, for names that mean something else than the tag of that name. */
    neutral?: boolean;
}

/** Tags that are each on or off, or unknown until clicked. */
export function TagChipGroup({ options, values, onChange, disabled = false, unknown, locked = [], neutral }: TagChipGroupProps) {
    return (
        <div className="tag-chip-group">
            {options.map((option) => {
                const on = values[option.name] || false;
                return <TagChip key={option.name} option={option} on={on} neutral={neutral} disabled={disabled || locked.includes(option.name)} unknown={values[option.name] === undefined ? unknown?.(option.name) : undefined} onClick={() => onChange(option.name, !on)} />;
            })}
        </div>
    );
}

interface ExclusiveTagChipGroupProps {
    options: TagOption[];
    selectedValue: string | null;
    /** The tag chosen, or null when the chosen one was clicked again. */
    onChange: (optionName: string | null) => void;
    disabled?: boolean;
}

/** Tags of which at most one is on. */
export function ExclusiveTagChipGroup({ options, selectedValue, onChange, disabled = false }: ExclusiveTagChipGroupProps) {
    return (
        <div className="tag-chip-group">
            {options.map((option) => {
                const on = selectedValue === option.name;
                return <TagChip key={option.name} option={option} on={on} disabled={disabled} onClick={() => onChange(on ? null : option.name)} />;
            })}
        </div>
    );
}
