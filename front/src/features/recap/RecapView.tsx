import type { ReactNode } from "react";
import { UserAvatar } from "../../shared/UserAvatar/UserAvatar";
import { Button, Card, Col, Flex, Grid, Rate, Row, Table, Tag, Typography } from "antd";
import { ArrowLeftOutlined, FireOutlined, FrownOutlined, PlayCircleOutlined, StarOutlined, TrophyOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { useAuthStore } from "../../AuthSlice";
import { getSessionRecap, useGetSessionRecap } from "../../api/generated/endpoints/sessions/sessions";
import type { PanDto, ParticipantRecapDto } from "../../api/generated/model";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { formatDate, formatNumber, formatRating, useLanguage } from "../../lib/language";
import { RankMedal } from "../../shared/RankMedal/RankMedal";
import { RatingFigure } from "../../shared/RatingFigure/RatingFigure";
import { displayName } from "../../shared/displayName";
import { KeyFigures } from "../../shared/KeyFigures/KeyFigures";
import { PageHeader } from "../../shared/PageHeader/PageHeader";
import { IngredientDisplay } from "../../shared/IngredientDisplay/IngredientDisplay";
import { LoadingPage } from "../../shared/Loading/Loading";
import { PanCardPhoto } from "../../shared/PanCard/PanCardPhoto";
import { PanPhotoButton } from "../history/components/PanPhotoButton";
import { RecapBingo } from "./RecapBingo";
import { RecapImageButtons } from "./RecapImageButtons";
import { FROM_RECAP } from "./story/openedFrom";
import "./RecapView.css";
import { EmptyState } from "../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../shared/icons/DomainIcons";

const { Title, Text } = Typography;

function UserBadge({ user }: { user: ParticipantRecapDto["user"] }) {
    return (
        <Flex align="center" gap={8} className="recap-user">
            <UserAvatar user={user} size={32} />
            <Text strong ellipsis>{user.name}</Text>
        </Flex>
    );
}

interface HighlightProps {
    icon: ReactNode;
    title: string;
    pan: PanDto;
    extra?: ReactNode;
}

function PanHighlight({ icon, title, pan, extra }: HighlightProps) {
    const { t } = useTranslation();
    return (
        <Card className="recap-highlight" title={<Flex gap={8} align="center">{icon}{title}</Flex>} extra={<>{extra}<PanPhotoButton pan={pan} /></>}>
            <PanCardPhoto pan={pan} />
            <Title level={5} className="recap-pan-name">{displayName(pan.name, t)}</Title>
            {pan.author && <UserBadge user={pan.author} />}
            {pan.ratings.length > 0 && (
                <Flex align="center" gap={8} className="mt-12">
                    <Rate disabled allowHalf value={pan.rating} className="recap-rating" />
                    <Text type="secondary">{t("recap.ratingCount", { count: pan.ratings.length })}</Text>
                </Flex>
            )}
            <Flex wrap="wrap" gap={4} className="mt-12">
                {pan.ingredients.map((ingredient) => (
                    <IngredientDisplay key={ingredient.id} ingredient={ingredient} variant="badge" showTags={false} />
                ))}
            </Flex>
        </Card>
    );
}

/** How a session went: what was rolled, the best and the boldest pans, and everyone's evening. */
export function RecapView() {
    const { t } = useTranslation();
    const language = useLanguage();
    const navigate = useNavigate();
    const me = useAuthStore((state) => state.user?.id);
    const phone = !Grid.useBreakpoint().sm;
    const { sessionKey = "" } = useParams<{ sessionKey: string }>();
    const { data: recap, isLoading, mutate } = useGetSessionRecap(
        { session_key: sessionKey },
        { swr: { enabled: !!sessionKey, onErrorRetry } },
    );

    // Not `mutate()`, which keeps the old answer and says nothing when the request fails.
    const refetch = () =>
        getSessionRecap({ session_key: sessionKey }).then((fresh) => {
            void mutate(fresh, { revalidate: false });
            return fresh;
        });

    const back = (
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(recap?.session.active ? `/${recap.session.id}/dashboard` : "/")}>
            {recap?.session.active ? t("recap.backToSession") : t("session.backToSessions")}
        </Button>
    );

    if (isLoading) return <LoadingPage />;
    // A refetch that failed keeps what was there.
    if (!recap) {
        return (
            <div className="recap-page">
                <Card>
                    <p>{t("session.sessionNotFound")}</p>
                    {back}
                </Card>
            </div>
        );
    }

    const rank = {
        title: "",
        key: "rank",
        width: 48,
        render: (_: unknown, __: ParticipantRecapDto, index: number) => <RankMedal rank={index + 1} language={language} />,
    };
    const xp = { title: "XP", key: "xp", width: phone ? 64 : undefined, render: (p: ParticipantRecapDto) => formatNumber(p.xp, language) };
    // A phone has no room for six columns: the figures go under the name.
    const columns = phone
        ? [
              rank,
              {
                  title: t("recap.who"),
                  key: "user",
                  render: (p: ParticipantRecapDto) => (
                      <Flex vertical gap={2}>
                          <UserBadge user={p.user} />
                          <Text type="secondary" className="recap-user-detail">
                              <span className="recap-figure">{t("dashboard.panCount", { count: p.pan_count })}</span>
                              {p.average_rating !== null && (
                                  <>
                                      {" · "}
                                      <span className="recap-figure"><RatingFigure value={p.average_rating} language={language} /></span>
                                  </>
                              )}
                              {" · "}
                              <span className="recap-figure">{t("recap.ratingsGivenCount", { count: p.ratings_given })}</span>
                          </Text>
                      </Flex>
                  ),
              },
              xp,
          ]
        : [
              rank,
              { title: t("recap.who"), key: "user", render: (p: ParticipantRecapDto) => <UserBadge user={p.user} /> },
              { title: t("recap.pans"), dataIndex: "pan_count", key: "pans" },
              xp,
              {
                  title: t("recap.averageRating"),
                  key: "average",
                  render: (p: ParticipantRecapDto) => (p.average_rating === null ? "–" : formatRating(p.average_rating, language)),
              },
              { title: t("recap.ratingsGiven"), dataIndex: "ratings_given", key: "given" },
          ];

    return (
        <div className="recap-page">
            <PageHeader
                title={recap.session.name}
                subtitle={
                    <>
                        <time dateTime={recap.session.timestamp}>{formatDate(recap.session.timestamp, language)}</time>
                        {" · "}
                        {recap.session.active ? <Tag color="processing">{t("recap.stillOpen")}</Tag> : <Tag>{t("recap.closed")}</Tag>}
                    </>
                }
                extra={back}
            />

            <KeyFigures
                className="mb-24"
                figures={[
                    { key: "pans", title: t("recap.pans"), value: recap.pan_count },
                    { key: "ratings", title: t("recap.ratings"), value: recap.rating_count },
                    { key: "participants", title: t("recap.participants"), value: recap.participants.length },
                ]}
            />

            {recap.participants.some(({ user, pan_count }) => user.id === me && pan_count > 0) && (
                <Button type="primary" size="large" icon={<PlayCircleOutlined />} className="recap-mine" onClick={() => navigate(`/recap/${sessionKey}/me`, { state: FROM_RECAP })}>
                    {t("myRecap.open")}
                </Button>
            )}

            <RecapImageButtons recap={recap} refetch={refetch} />

            {recap.pan_count === 0 ? (
                <Card><EmptyState icon={<PanIcon />} title={t("recap.nothingRolled")} /></Card>
            ) : (
                <>
                    <Row gutter={[16, 16]} className="mb-24">
                        {recap.best_pan && (
                            <Col xs={24} md={12}>
                                <PanHighlight icon={<StarOutlined />} title={t("recap.bestPan")} pan={recap.best_pan} />
                            </Col>
                        )}
                        {recap.boldest_pan && (
                            <Col xs={24} md={12}>
                                <PanHighlight
                                    icon={<FireOutlined />}
                                    title={t("recap.boldestPan")}
                                    pan={recap.boldest_pan.pan}
                                    extra={<Tag color="orange">{formatNumber(recap.boldest_pan.xp, language)} XP</Tag>}
                                />
                            </Col>
                        )}
                        {recap.worst_pan && (
                            <Col xs={24} md={12}>
                                <PanHighlight icon={<FrownOutlined />} title={t("recap.worstPan")} pan={recap.worst_pan} />
                            </Col>
                        )}
                        {recap.favorite_ingredient && (
                            <Col xs={24} md={12}>
                                <Card className="recap-highlight" title={<Flex gap={8} align="center"><TrophyOutlined />{t("recap.favoriteIngredient")}</Flex>}>
                                    <IngredientDisplay ingredient={recap.favorite_ingredient.ingredient} variant="card" />
                                    <Text type="secondary">
                                        {t("recap.inPans", { count: recap.favorite_ingredient.pan_count })}
                                    </Text>
                                </Card>
                            </Col>
                        )}
                    </Row>
                    {!recap.best_pan && <Text type="secondary">{t("recap.nothingRated")}</Text>}
                </>
            )}

            <RecapBingo sessionKey={sessionKey} />

            <Card title={t("recap.participants")} className="mt-24">
                <Table
                    rowKey={(p) => p.user.id}
                    columns={columns}
                    dataSource={recap.participants}
                    pagination={false}
                    size="middle"
                    scroll={phone ? undefined : { x: "max-content" }}
                    tableLayout={phone ? "fixed" : undefined}
                />
            </Card>
        </div>
    );
}
