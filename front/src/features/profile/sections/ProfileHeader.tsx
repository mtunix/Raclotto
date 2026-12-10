import { Button, Card, Typography } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "../../../AuthSlice";
import type { UserProfileDto } from "../../../api/generated/model";
import { canGeneratePicture } from "../../../model/permissions";
import { useImageGeneration } from "../../../shared/imageGeneration";
import { ProfilePictureManager } from "../../../shared/ProfilePictureManager";
import { useMyPictureActions } from "../useMyPictureActions";
import { LevelSummary } from "./LevelSummary";
import "../profile.css";

const { Title, Text } = Typography;

interface ProfileHeaderProps {
  profile: UserProfileDto;
  userId: number;
  isOwnProfile: boolean;
  /** Only the signed-in user's own email is known. */
  email?: string | null;
}

/** The user's picture, name, email and level; on their own profile also changing the picture. */
export function ProfileHeader({ profile, userId, isOwnProfile, email }: ProfileHeaderProps) {
  const { t } = useTranslation();
  const { changing, generating, change, regenerate } = useMyPictureActions(isOwnProfile, profile.level?.id);
  const canGenerate = useImageGeneration();
  const mayGenerate = useAuthStore((state) => canGeneratePicture(state.user));

  return (
    <Card classNames={{ body: "profile-header" }}>
      <div className="profile-picture">
        <ProfilePictureManager
          currentPicture={profile.profile_picture}
          onPictureChange={change}
          disabled={changing || generating}
          size={112}
          showLabel={isOwnProfile}
          userName={profile.name}
          userColor={profile.color}
          isOwnProfile={isOwnProfile}
          userId={userId}
        />
        {isOwnProfile && canGenerate && (
          <Button type="text" size="small" icon={<ReloadOutlined />} onClick={regenerate} loading={generating} disabled={changing}>
            {generating ? t("image.regenerating") : t("image.regeneratePicture")}
          </Button>
        )}
        {/* A guest learns what keeping the account brings; a server without image generation needs no word. */}
        {isOwnProfile && !canGenerate && !mayGenerate && (
          <Text type="secondary" className="profile-picture-hint">
            {t("image.generationForKeptAccounts")}
          </Text>
        )}
      </div>
      <div className="profile-identity">
        <Title level={2} className="profile-name">
          {profile.name || t("profile.unknownUser")}
        </Title>
        {email && (
          <Text type="secondary" className="profile-email">
            {email}
          </Text>
        )}
        {profile.level && (
          <LevelSummary level={profile.level} nextLevel={profile.next_level} experiencePoints={profile.experience_points} />
        )}
      </div>
    </Card>
  );
}
