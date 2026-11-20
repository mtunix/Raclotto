import { useEffect, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { updateMe } from "../../../api/generated/endpoints/auth/auth";
import type { MeDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { mutatePanLists } from "../../../lib/api/swrHooks";
import { type DietPreferences, normalizeDiet } from "../../../model/diet";
import { useDietPreferences } from "../../../shared/useDietPreferences";

/** The user tab's fields besides the diet; saved together with it. */
export type Profile = Pick<MeDto, "name" | "color" | "language" | "border_style" | "border_texture" | "glow_effect">;

interface Saved {
    profile: Profile;
    diet: DietPreferences;
}

function savedOf(me: MeDto): Saved {
    const { name, color, language, border_style, border_texture, glow_effect } = me;
    const { meat, vegetarian, vegan, fish, gluten, histamine, fructose, lactose } = me;
    return {
        profile: { name, color, language, border_style, border_texture, glow_effect },
        diet: { meat, vegetarian, vegan, fish, gluten, histamine, fructose, lactose },
    };
}

function same<T extends object>(a: T, b: T): boolean {
    return (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
}

/** The signed-in user's settings as a form: edited locally, saved in one PATCH once something changed. */
export function useUserSettingsForm() {
    const { t } = useTranslation();
    const me = useAuthStore((state) => state.user);
    const loadFailed = useAuthStore((state) => state.userLoadFailed);
    const setUser = useAuthStore((state) => state.setUser);
    const { prefs: diet, setPrefs: setDiet, setChecked } = useDietPreferences();
    const [profile, setProfile] = useState<Profile | null>(null);
    const [saved, setSaved] = useState<Saved | null>(null);
    const [saving, setSaving] = useState(false);

    // Loaded again whenever the user changes, which saving does too.
    const [loadedFrom, setLoadedFrom] = useState<MeDto | null>(null);
    if (me && me !== loadedFrom) {
        setLoadedFrom(me);
        const loaded = savedOf(me);
        setProfile(loaded.profile);
        setDiet(loaded.diet);
        setSaved(loaded);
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

    function save() {
        if (!dirty || saving || !profile) return;
        setSaving(true);
        // The backend stores the diet with its hierarchy applied; send what it will keep.
        void updateMe({ ...profile, ...normalizeDiet(diet) })
            .then((updated) => {
                setUser(updated);
                // Pan cards show their author's border.
                void mutatePanLists();
                message.success(t("common.saved"));
            })
            .catch((e: unknown) => {
                console.error("Failed to save user settings:", e);
                message.error(t("settings.saveFailed"));
            })
            .finally(() => setSaving(false));
    }

    return { me, loading: me === null, saving, profile, diet, dirty, change, setChecked, save };
}
