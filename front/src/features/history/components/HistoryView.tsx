import { useState } from "react";
import {createPan, useGetPanFilterOptions} from "../../../api/generated/endpoints/pans/pans";
import type {PanDto} from "../../../api/generated/model";
import {Card, Row, Col, Rate, Button, Tag, message, Grid, Modal} from "antd";
import {useTranslation} from "react-i18next";
import {useAuthStore} from "../../../AuthSlice";
import {CopyOutlined, DownOutlined, FilterOutlined, StarFilled, StarOutlined, UpOutlined} from "@ant-design/icons";
import {useNavigate, useParams} from "react-router";
import { PanCard, PanCardHeader, PanCardIngredients, PanScore } from "../../../shared/PanCard/PanCard";
import { PanCardPhoto } from "../../../shared/PanCard/PanCardPhoto";
import { UserAvatar } from "../../../shared/UserAvatar/UserAvatar";
import "./HistoryView.css";
import { HistoryCloneConfirmModal } from "./HistoryCloneConfirmModal";
import { PanActionsMenu } from "./PanActionsMenu";
import { PanPhotoButton } from "./PanPhotoButton";
import { RollSessionModals } from "../../generation/RollSessionModals";
import { useRollSession } from "../../generation/rollSession";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";
import { usePanPages } from "../usePanPages";
import { useHistoryFilters } from "../useHistoryFilters";
import { ratePan } from "../../rating/ratePan";
import {SortingControls} from "./SortingControls";
import {FilterControls} from "./FilterControls";
import {displayName} from "../../../shared/displayName";
import {askOnce} from "../../../lib/api/askOnce";
import {onErrorRetry} from "../../../lib/api/swrHooks";
import {useChange} from "../../../lib/api/useChange";
import {formatDateTime, formatWhen, useLanguage} from "../../../lib/language";
import { LoadingCards } from "../../../shared/Loading/Loading";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";
import { useCurrentSession } from "../../../shared/currentSession";


export function HistoryView() {
    const { t } = useTranslation();
    const language = useLanguage();
    const navigate = useNavigate();
    const params = useParams<{sessionId: string}>();
    const sessionId = params.sessionId || "";
    const session = useCurrentSession();
    const sessionKey = session.key;
    const currentUser = useAuthStore((state) => state.user);
    const avoidsAllergen = useAvoidsAllergen();
    const [cloningPanId, setCloningPanId] = useState<number | null>(null);
    const [cloneConfirmVisible, setCloneConfirmVisible] = useState(false);
    // The reason a copy failed, which can name several ingredients; too much for a toast.
    const [refusal, setRefusal] = useState<string | null>(null);
    const [selectedPan, setSelectedPan] = useState<PanDto | null>(null);
    const cloneRoll = useRollSession(sessionKey);
    const ratingChange = useChange();
    const { filters, filterCount, setSort, setDirection, setUsers, setRatings, setIngredientCounts, clearFilters } = useHistoryFilters();
    const [filtersExpanded, setFiltersExpanded] = useState(false);
    const screens = Grid.useBreakpoint();
    // antd's breakpoints are minimum widths: anything narrower than md (768px) is a phone.
    const isMobile = !screens.md;
    const { pans, hasMore, loadMore, isLoading: waiting } = usePanPages({
        session_key: sessionKey,
        user_id: filters.users,
        rating: filters.ratings,
        ingredient_count: filters.ingredientCounts,
        sort: filters.sort,
        direction: filters.direction,
    });
    const { data: filterOptions } = useGetPanFilterOptions(
        { session_key: sessionKey },
        { swr: { onErrorRetry, revalidateOnFocus: false } },
    );
    // A filter that matches nothing leaves its controls in place to clear it.
    const showControls = pans.length > 0 || filterCount > 0 || Boolean(filterOptions?.users.length);

    function onRating(id: number, rating: number) {
        void ratingChange.run(() => ratePan(id, rating), { failed: t("common.rateFailed") });
    }

    function onClonePan(pan: PanDto) {
        setCloningPanId(pan.id);
        const asked = { name: pan.name, ingredients: pan.ingredients.map((ing) => ing.id) };
        void cloneRoll
            .roll(
                () => askOnce(["clone", sessionKey, pan.id, asked], (roll_id) => createPan({ ...asked, roll_id }, { session_key: sessionKey })),
                { animated: false, failure: "history.panCloneFailed", showFailure: setRefusal },
            )
            .then((cloned) => {
                if (cloned) message.success(t("history.panCloned"));
            })
            .finally(() => {
                setCloningPanId(null);
            });
    }

    function handleCloneClick(pan: PanDto) {
        setSelectedPan(pan);
        setCloneConfirmVisible(true);
    }

    function handleCloneConfirm() {
        if (!selectedPan) {
            setCloneConfirmVisible(false);
            return;
        }

        setCloneConfirmVisible(false);
        onClonePan(selectedPan);
    }

    function handleCloneCancel() {
        setCloneConfirmVisible(false);
    }

    function handleProfileClick(userId?: number) {
        if (userId && sessionId) {
            const profileRoute = `/${sessionId}/profile/${userId}`;
            void navigate(profileRoute);
        }
    }

    const sortingControls = (
        <SortingControls
            sortField={filters.sort}
            sortDirection={filters.direction}
            onSortFieldChange={setSort}
            onSortDirectionChange={setDirection}
        />
    );
    const filterControls = (
        <FilterControls
            selectedUsers={filters.users}
            selectedRatings={filters.ratings}
            selectedIngredientCounts={filters.ingredientCounts}
            uniqueUsers={filterOptions?.users ?? []}
            uniqueRatings={filterOptions?.ratings ?? []}
            uniqueIngredientRanges={filterOptions?.ingredient_counts ?? []}
            onUsersChange={setUsers}
            onRatingsChange={setRatings}
            onIngredientCountsChange={setIngredientCounts}
            onClearFilters={clearFilters}
        />
    );

    const renderPanCard = (pan: PanDto) => {
        const author = pan.author;
        const userRating = currentUser ? pan.ratings.find((r) => r.user_id === currentUser.id)?.rating : undefined;

        return (
            <Col xs={24} md={12} xl={8} key={pan.id}>
                <PanCard author={author} highlights={pan.highlights}>
                    <PanCardHeader
                        title={displayName(pan.name, t)}
                        meta={
                            <>
                                {author ? (
                                    <button type="button" className="pan-card-meta-person" onClick={() => handleProfileClick(author.id)}>
                                        <UserAvatar user={author} size={20} />
                                        {author.name}
                                    </button>
                                ) : (
                                    <span>{t("profile.unknownUser")}</span>
                                )}
                                <span aria-hidden>·</span>
                                <time dateTime={pan.timestamp} title={formatDateTime(pan.timestamp, language)}>
                                    {formatWhen(pan.timestamp, language)}
                                </time>
                                <PanScore rating={pan.rating} count={pan.ratings.length} />
                            </>
                        }
                        extra={
                            <>
                                <PanPhotoButton pan={pan} />
                                <PanActionsMenu pan={pan} />
                            </>
                        }
                    />
                    <PanCardPhoto pan={pan} />
                    <PanCardIngredients ingredients={pan.ingredients} />
                    <div className="pan-card-footer">
                        <Rate
                            value={userRating ?? 0}
                            onChange={(rating: number) => onRating(pan.id, rating)}
                            allowHalf
                            character={({ index = 0, value = 0 }) => (value > index ? <StarFilled /> : <StarOutlined />)}
                            aria-label={t("history.yourRating")}
                            className="history-rate"
                        />
                        <Button
                            type="text"
                            size="small"
                            icon={<CopyOutlined />}
                            className="history-clone-button"
                            onClick={() => handleCloneClick(pan)}
                            loading={cloningPanId === pan.id}
                            disabled={cloningPanId !== null}
                        >
                            {t("history.iWantThisToo")}
                        </Button>
                    </div>
                </PanCard>
            </Col>
        );
    };

    return (
        <div>
            <HistoryCloneConfirmModal
                visible={cloneConfirmVisible}
                onConfirm={handleCloneConfirm}
                onCancel={handleCloneCancel}
                title={t("history.cloneConfirmTitle")}
                message={
                    avoidsAllergen
                        ? `${t("history.cloneConfirmMessage")} ${t("history.cloneConfirmAllergens")}`
                        : t("history.cloneConfirmMessage")
                }
            />

            <Modal
                open={refusal !== null}
                title={t("history.panCloneFailed")}
                onCancel={() => setRefusal(null)}
                footer={
                    <Button type="primary" onClick={() => setRefusal(null)}>
                        {t("common.close")}
                    </Button>
                }
            >
                {refusal}
            </Modal>

            <RollSessionModals roll={cloneRoll} />
            {showControls && (
                isMobile ? (
                    <div className="history-toolbar">
                        <Button
                            onClick={() => setFiltersExpanded(!filtersExpanded)}
                            aria-expanded={filtersExpanded}
                            icon={<FilterOutlined />}
                            className="history-filters-toggle"
                        >
                            {t("history.sortAndFilters")}
                            {filterCount > 0 && <Tag className="ml-8">{filterCount}</Tag>}
                            {filtersExpanded ? <UpOutlined className="history-filters-arrow" /> : <DownOutlined className="history-filters-arrow" />}
                        </Button>
                        {filtersExpanded && (
                            <div className="history-toolbar-panel">
                                {sortingControls}
                                {filterControls}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="history-toolbar">
                        {sortingControls}
                        <span className="history-toolbar-divider" aria-hidden />
                        {filterControls}
                    </div>
                )
            )}

            {waiting && pans.length === 0 ? (
                <LoadingCards count={6} rows={4} />
            ) : pans.length > 0 ? (
                <>
                    <Row gutter={[16, 16]}>
                        {pans.map(renderPanCard)}
                    </Row>
                    {hasMore && (
                        <div className="history-more">
                            <Button 
                                type="primary" 
                                loading={waiting}
                                onClick={loadMore}
                                size="large"
                            >
                                {t("history.loadMore")}
                            </Button>
                        </div>
                    )}
                </>
            ) : (
                <Card>
                    <EmptyState
                        icon={<PanIcon />}
                        title={t("history.noPans")}
                        action={
                            <Button type="primary" icon={<PanIcon />} onClick={() => void navigate(`/${sessionId}/generate`)}>
                                {t("history.rollFirst")}
                            </Button>
                        }
                    />
                </Card>
            )}
        </div>
    );
}

