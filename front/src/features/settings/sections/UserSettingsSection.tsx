import { Card, Input, Select } from "antd";
import { useTranslation } from "react-i18next";
import { DietPicker } from "../../../shared/DietPicker/DietPicker";
import { AllergenNotice } from "../../../shared/MainScreen/AllergenNotice";
import { CardFrameSection } from "./CardFrameSection";
import { ChangePasswordSection } from "./ChangePasswordSection";
import { KeepAccountSection } from "./KeepAccountSection";
import { useUserSettingsForm } from "./useUserSettingsForm";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../SettingsView.css";
import { LoadingBlock } from "../../../shared/Loading/Loading";
import { SaveBar, SettingsField } from "./SettingsField";



export function UserSettingsSection() {
    const { t } = useTranslation();
    const { me, loading, saving, profile, diet, dirty, change, changeFrame, setChecked, save } = useUserSettingsForm();

    return (
        <div className="settings-user-tab">
            {/* First, as the notice on every page sends guests here for it. */}
            {me?.is_guest && <KeepAccountSection />}
            {loading || !profile ? (
                <Card className="settings-card">
                    <LoadingBlock rows={6} />
                </Card>
            ) : (
                <Card className="settings-card" classNames={{ body: "settings-form" }}>
                    <SettingsField label={t("settings.iAm")} htmlFor="settings-name">
                        <Input
                            id="settings-name"
                            size="large"
                            value={profile.name}
                            onChange={(e) => change("name", e.target.value)}
                            placeholder={t("common.enterName")}
                            maxLength={MAX_NAME_LENGTH}
                            disabled={saving}
                        />
                    </SettingsField>

                    <SettingsField label={t("frame.title")} help={t("settings.frameDescription")}>
                        <CardFrameSection name={profile.name} frame={profile} saving={saving} onChange={changeFrame} />
                    </SettingsField>

                    <SettingsField label={t("settings.language")} htmlFor="settings-language">
                        <Select
                            id="settings-language"
                            value={profile.language}
                            onChange={(value) => change("language", value)}
                            disabled={saving}
                            size="large"
                            className="full-width"
                            options={[
                                { value: "en", label: "English" },
                                { value: "de", label: "Deutsch" },
                            ]}
                        />
                    </SettingsField>

                    <AllergenNotice />
                    <SettingsField label={t("settings.allOkToSnack")} help={t("settings.dietDescription")}>
                        <DietPicker values={diet} onChange={setChecked} disabled={saving} />
                    </SettingsField>

                    <SaveBar dirty={dirty} saving={saving} onSave={save} />
                </Card>
            )}
            {!me?.is_guest && <ChangePasswordSection />}
        </div>
    );
}
