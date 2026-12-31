import { useEffect, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import type { MeDto } from "../../../api/generated/model";
import type { FrameChoice } from "../../../model/cardFrames";
import { useAuthStore } from "../../../AuthSlice";
import { useChange } from "../../../lib/api/useChange";
import { ALLERGENS, CATEGORIES, type DietFlags, type DietPreferences, dietOf, normalizeDiet } from "../../../model/diet";
import { myAccount } from "../../../shared/myAccount";
import { useDietPreferences } from "../../../shared/useDietPreferences";

/** The user tab's fields besides the diet; saved together with it. */
export type Profile = Pick<MeDto, "name" | "color" | "language" | "border_style" | "border_texture" | "border_effect">;

interface Saved {
    profile: Profile;
    diet: DietPreferences;
}

function savedOf(me: MeDto): Saved {
    const { name, color, language, border_style, border_texture, border_effect } = me;
    return {
        profile: { name, color, language, border_style, border_texture, border_effect },
        diet: dietOf(me),
    };
}

function same<T extends object>(a: T, b: T): boolean {
    return (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
}

/** The fields of `edited` that differ from `saved`. */
function changed<T extends object>(edited: T, saved: T): Partial<T> {
    const result: Partial<T> = {};
    for (const key of Object.keys(edited) as (keyof T)[]) {
        if (edited[key] !== saved[key]) result[key] = edited[key];
    }
    return result;
}

/** What is stored `now`, under what was edited here since `before`; what is avoided elsewhere since stays avoided. */
function rebased(edited: Saved, before: Saved, now: Saved): Saved {
    const diet = { ...now.diet, ...changed(edited.diet, before.diet) };
    // One hierarchy: half of it from elsewhere could take back what was edited here.
    const { meat, vegetarian, vegan } = edited.diet;
    if (!same<DietFlags>({ meat, vegetarian, vegan }, before.diet)) Object.assign(diet, { meat, vegetarian, vegan });
    for (const flag of [...CATEGORIES, ...ALLERGENS]) {
        if (before.diet[flag] && !now.diet[flag]) diet[flag] = false;
    }
    return { profile: { ...now.profile, ...changed(edited.profile, before.profile) }, diet: normalizeDiet(diet) };
}

/**
 * The signed-in user's settings as a form: edited locally, saved in one PATCH once something changed. What changes
 * elsewhere meanwhile, on another device or by keeping the account, arrives in the fields nobody has edited here.
 */
export function useUserSettingsForm() {
    const { t } = useTranslation();
    const me = useAuthStore((state) => state.user);
    const loadFailed = useAuthStore((state) => state.userLoadFailed);
    const { prefs: diet, setPrefs: setDiet, setChecked } = useDietPreferences();
    const [profile, setProfile] = useState<Profile | null>(null);
    const [saved, setSaved] = useState<Saved | null>(null);
    const { pending: saving, run } = useChange();

    function show(form: Saved) {
        setProfile(form.profile);
        setDiet(form.diet);
    }

    const [loadedFrom, setLoadedFrom] = useState<MeDto | null>(null);
    if (me && me !== loadedFrom) {
        setLoadedFrom(me);
        const now = savedOf(me);
        setSaved(now);
        show(profile && saved && loadedFrom?.id === me.id ? rebased({ profile, diet }, saved, now) : now);
    }

    useEffect(() => {
        if (loadFailed) {
            message.error(t("settings.loadFailed"));
        }
    }, [loadFailed, t]);

    const dirty = saved !== null && profile !== null && (!same(profile, saved.profile) || !same(diet, saved.diet));

    function change<K extends keyof Profile>(field: K, value: Profile[K]) {
        setProfile((current) => (current ? { ...current, [field]: value } : current));
    }

    function changeFrame(frame: FrameChoice) {
        setProfile((current) => (current ? { ...current, ...frame } : current));
    }

    function save() {
        if (!dirty || saving || !profile || !saved) return;
        // The notice stands right above the diet, so whoever changes the diet has seen it.
        const settlesNotice = me?.allergen_notice_due === true && !same(diet, saved.diet);
        // Unchanged fields stay out: a name or color stored before the backend's limits would refuse the save, and
        // an allergen avoided since on another device would be tolerated again.
        const changes = {
            ...changed(profile, saved.profile),
            ...changed(diet, saved.diet),
            ...(settlesNotice && { allergen_notice_due: false as const }),
        };
        // Nothing can be edited while it saves, so all of it was sent; the backend may have tidied it.
        void run(() => myAccount.update(changes).then((me) => show(savedOf(me))), {
            failed: t("settings.saveFailed"),
            succeeded: t("common.saved"),
        });
    }

    return { me, loading: me === null, saving, profile, diet, dirty, change, changeFrame, setChecked, save };
}
