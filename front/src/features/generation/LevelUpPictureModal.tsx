import { useEffect, useState } from "react";
import { Button, Modal, Spin, Typography } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { GeneratedPictureDto } from "../../api/generated/model";
import { useChange } from "../../lib/api/useChange";
import { generationRefusals } from "../../shared/imageGeneration";
import { generateMyPicture } from "../../shared/myProfilePicture";
import "./LevelUpPictureModal.css";

const { Title, Text } = Typography;

interface LevelUpPictureModalProps {
  /** Opening the modal starts generating the picture for `levelId`. */
  open: boolean;
  levelId?: number;
  onClose: () => void;
}

/**
 * Level-up reward: generates a new profile picture for the reached level,
 * shows a spinner while it is generated and the picture once it is ready.
 */
export function LevelUpPictureModal({
  open,
  levelId,
  onClose,
}: LevelUpPictureModalProps) {
  const { t } = useTranslation();
  const [newProfilePicture, setNewProfilePicture] =
    useState<GeneratedPictureDto | null>(null);
  const generating = open && levelId ? levelId : null;
  const [generatingFor, setGeneratingFor] = useState(generating);
  if (generatingFor !== generating) {
    setGeneratingFor(generating);
    setNewProfilePicture(null);
  }

  const { run } = useChange();

  useEffect(() => {
    if (!open || !levelId) return;
    let cancelled = false;
    void run(
      () =>
        generateMyPicture(levelId).then((picture) => {
          if (!cancelled) setNewProfilePicture(picture);
        }),
      { failed: t("image.profilePictureError"), byStatus: generationRefusals(t) },
    ).then((generated) => {
      if (!generated && !cancelled) onClose();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line @eslint-react/exhaustive-deps -- one generation per open level; a new onClose, run or t must not start another
  }, [open, levelId]);

  const handleClose = () => {
    setNewProfilePicture(null);
    onClose();
  };

  return (
    <>
      <Modal
        open={open && !newProfilePicture}
        footer={null}
        width={440}
        centered
        closable={false}
        classNames={{ body: "level-up-generating" }}
      >
        <div className="level-up-generating-art" aria-hidden>
          <PictureOutlined />
        </div>
        <Spin size="large" />
        <Title level={3} className="level-up-heading">
          {t("image.generatingProfilePicture")}
        </Title>
        <Text type="secondary">{t("image.generatingMessage")}</Text>
      </Modal>

      {open && newProfilePicture && (
        <Modal
          open={open}
          onCancel={handleClose}
          width={480}
          centered
          closable
          classNames={{ body: "level-up-picture" }}
          footer={
            <Button type="primary" size="large" block onClick={handleClose}>
              {t("common.close")}
            </Button>
          }
        >
          <Text className="level-up-eyebrow">{t("level.leveledUp")}</Text>
          <Title level={2} className="level-up-title">
            {t("image.yourNewProfilePicture")}
          </Title>
          <img
            src={`data:${newProfilePicture.mime_type};base64,${newProfilePicture.image_base64}`}
            alt={t("image.newAvatarAlt")}
            className="level-up-picture-image"
          />
          <Text type="secondary">{t("image.profilePictureUpdated")}</Text>
        </Modal>
      )}
    </>
  );
}
