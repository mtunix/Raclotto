import { Card, Form, Input, Button, Divider, Select, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { TagChipGroup } from "../../../shared/TagChipGroup";
import { CardFrameSection } from "./CardFrameSection";
import { ChangePasswordSection } from "./ChangePasswordSection";
import { KeepAccountSection } from "./KeepAccountSection";
import { useUserSettingsForm } from "./useUserSettingsForm";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../SettingsView.css";

const { Text } = Typography;

const DIET_OPTIONS = [
    { name: "meat", key: "tags.meat" },
    { name: "vegetarian", key: "tags.vegetarian" },
    { name: "vegan", key: "tags.vegan" },
    { name: "fish", key: "tags.fish" },
    { name: "histamine", key: "tags.histamine" },
    { name: "gluten", key: "tags.gluten" },
    { name: "fructose", key: "tags.fructose" },
    { name: "lactose", key: "tags.lactose" },
];

export function UserSettingsSection() {
    const { t } = useTranslation();
    const { me, loading, saving, profile, diet, dirty, change, changeFrame, setChecked, save } = useUserSettingsForm();

    return (
        <div className="settings-user-tab">
            {loading || !profile ? (
                <div className="empty-state">
                    <Button type="text" disabled>
                        <span className="settings-loading-label">
                            <Text>{t("common.loading")}</Text>
                        </span>
                    </Button>
                </div>
            ) : (
                <Card 
                    className="settings-card"
                    classNames={{ body: "settings-card-body" }}
                >
                    <Form.Item 
                        label={<span className="settings-section-title">{t("settings.iAm")}</span>} 
                        className="settings-form-item-spacing"
                        labelCol={{ span: 24 }}
                        wrapperCol={{ span: 24 }}
                    >
                        <Input
                            size="large"
                            value={profile.name}
                            onChange={(e) => change("name", e.target.value)}
                            placeholder={t("common.enterName")}
                            maxLength={MAX_NAME_LENGTH}
                            disabled={saving}
                        />
                    </Form.Item>

                    <div className="settings-section-divider">
                        <Divider className="settings-section-divider-inner">
                            <span className="settings-section-title">{t("frame.title")}</span>
                        </Divider>
                    </div>
                    <CardFrameSection name={profile.name} frame={profile} saving={saving} onChange={changeFrame} />
                    <Divider />

                    <Form.Item 
                        label={<span className="settings-section-title">{t("settings.language")}</span>} 
                        className="settings-form-item-spacing"
                        labelCol={{ span: 24 }}
                        wrapperCol={{ span: 24 }}
                    >
                        <Select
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
                        <div className="settings-help-text">
                            <Text type="secondary" className="settings-help-text-small">
                                {t("settings.languageDescription")}
                            </Text>
                        </div>
                    </Form.Item>
                    <Form.Item 
                        label={<span className="settings-section-title">{t("settings.allOkToSnack")}</span>} 
                        className="settings-form-item-spacing"
                        labelCol={{ span: 24 }}
                        wrapperCol={{ span: 24 }}
                    >
                        <TagChipGroup
                            options={DIET_OPTIONS}
                            values={diet}
                            onChange={setChecked}
                            disabled={saving}
                        />
                    </Form.Item>
                    <Form.Item className="mb-0">
                        <Button
                            type="primary"
                            size="large"
                            onClick={save}
                            loading={saving}
                            disabled={!dirty || saving}
                            block
                            className="settings-save-button-large"
                        >
                            {t("common.save")}
                        </Button>
                    </Form.Item>
                </Card>
            )}
            {me?.is_guest ? <KeepAccountSection /> : <ChangePasswordSection />}
        </div>
    );
}
