import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { PanIcon } from '../../../shared/icons/DomainIcons';
import './PreparationTypeCard.css';

const { Text } = Typography;

interface PreparationTypeCardProps {
    preparationType: {
        id: number;
        name: string;
    };
}

/** How the rolled pan is to be prepared. */
export function PreparationTypeCard({ preparationType }: PreparationTypeCardProps) {
    const { t } = useTranslation();
    return (
        <div className="preparation-type">
            <PanIcon className="preparation-type-icon" />
            <div>
                <Text type="secondary" className="preparation-type-label">
                    {t("generate.preparationType")}
                </Text>
                <Text strong className="preparation-type-name">
                    {preparationType.name}
                </Text>
            </div>
        </div>
    );
}
