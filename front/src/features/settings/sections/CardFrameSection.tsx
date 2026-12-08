import { ColorPicker, Space, Spin, Tag, Typography } from "antd";
import { LockOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useListCardFrames } from "../../../api/generated/endpoints/auth/auth";
import type { FrameOptionDto, FrameOptionDtoSlot } from "../../../api/generated/model";
import { formatRating, useLanguage } from "../../../lib/language";
import { type FrameChoice, type FrameValue, wearing, worn } from "../../../model/cardFrames";
import { achievementTitle } from "../../../shared/achievementText";
import { PanCard } from "../../../shared/PanCard/PanCard";
import { panFrame } from "../../../shared/PanCard/panFrame";
import "./CardFrameSection.css";

const { Text, Title } = Typography;

const SLOTS: FrameOptionDtoSlot[] = ["style", "texture", "effect"];

interface Swatch {
  value: FrameValue;
  unlocked: boolean;
  option: FrameOptionDto | null;
}

interface CardFrameSectionProps {
  name: string;
  frame: FrameChoice;
  saving: boolean;
  onChange: (frame: FrameChoice) => void;
}

/** The pan card frame: a preview of the unsaved choice and every option, locked ones with what unlocks them. */
export function CardFrameSection({ name, frame, saving, onChange }: CardFrameSectionProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: options, error } = useListCardFrames();

  const swatches = (slot: FrameOptionDtoSlot): Swatch[] => [
    // Taking the texture off is no option of the catalog's: the strip shows the frame's colour.
    ...(slot === "texture" ? [{ value: null, unlocked: true, option: null }] : []),
    ...(options ?? []).filter((o) => o.slot === slot).map((o) => ({ value: o.value, unlocked: o.unlocked, option: o })),
  ];

  const picker = (slot: FrameOptionDtoSlot) => (
    <div className="frame-slot" role="group" aria-labelledby={`frame-slot-${slot}`}>
      <Text strong id={`frame-slot-${slot}`} className="frame-slot-label">
        {t(`frame.slot.${slot}`)}
      </Text>
      <div className="frame-swatches">
        {swatches(slot).map((swatch) => {
          const sample = panFrame(wearing(frame, slot, swatch.value));
          const selected = worn(frame, slot) === swatch.value;
          // What unlocks an option only matters while it is locked; a season always does.
          const need = swatch.option && (!swatch.unlocked || swatch.option.season) ? requirement(swatch.option, t) : null;
          return (
            <button
              key={swatch.value ?? "none"}
              type="button"
              className={selected ? "frame-swatch frame-swatch-selected" : "frame-swatch"}
              aria-pressed={selected}
              disabled={saving || !swatch.unlocked}
              onClick={() => onChange(wearing(frame, slot, swatch.value))}
            >
              <span className={`frame-swatch-sample ${sample.className}`} style={sample.style}>
                <span className="pan-frame-accent" style={sample.accent} />
              </span>
              <span className="frame-swatch-name">{t(`frame.${slot}.${swatch.value ?? "none"}`)}</span>
              {need && (
                <span className="frame-swatch-need">
                  {!swatch.unlocked && <LockOutlined />} {need}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="frame-section">
      <div className="frame-preview">
        <PanCard author={frame} highlights={["top_rated"]}>
          <div className="pan-card-header">
            <Space orientation="vertical" size={0} className="pan-card-heading">
              <Title level={4} className="pan-card-title">
                {t("frame.previewPan")}
              </Title>
              <Text type="secondary" className="pan-card-meta">
                {t("history.consumedBy")} <strong>{name}</strong>
              </Text>
            </Space>
            <Tag color="gold" className="pan-card-score">
              {formatRating(4.5, language)}
            </Tag>
          </div>
        </PanCard>
      </div>

      <div className="frame-slot">
        <Text strong className="frame-slot-label">
          {t("frame.slot.color")}
        </Text>
        <ColorPicker
          // The backend takes #rrggbb; a translucent color stored before it checked, or typed with its
          // alpha, loses the alpha antd appends.
          value={frame.color.slice(0, 7)}
          onChangeComplete={(color) => onChange({ ...frame, color: color.toHexString().slice(0, 7) })}
          disabled={saving}
          disabledAlpha
          showText
          format="hex"
          className="frame-color-picker"
        />
      </div>

      {options ? (
        SLOTS.map((slot) => <div key={slot}>{picker(slot)}</div>)
      ) : error ? (
        <Text type="secondary">{t("frame.loadFailed")}</Text>
      ) : (
        <Spin />
      )}
    </div>
  );
}

/** What unlocks the option, or the season it is worn in; null for one anyone may wear. */
function requirement(option: FrameOptionDto, t: (key: string, options?: Record<string, unknown>) => string): string | null {
  if (option.level) {
    return t("frame.needsLevel", { number: option.level.id, name: t(option.level.name, { defaultValue: option.level.name }) });
  }
  if (option.achievement) return achievementTitle({ key: option.achievement }, t);
  if (option.season) return t(`frame.season.${option.season}`);
  return null;
}
