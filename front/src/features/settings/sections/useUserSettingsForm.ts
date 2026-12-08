import { useEffect, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { updateMe } from "../../../api/generated/endpoints/auth/auth";
import type { MeDto } from "../../../api/generated/model";
import type { FrameChoice } from "../../../model/cardFrames";
import { useAuthStore } from "../../../AuthSlice";
import { report } from "../../../lib/api/changes";
import { type DietPreferences, normalizeDiet } from "../../../model/diet";
import { useDietPreferences } from "../../../shared/useDietPreferences";

/** The user tab's fields besides the diet; saved together with it. */
export type Profile = Pick<MeDto, "name" | "color" | "language" | "border_style" | "border_texture" | "border_effect">;

interface Saved {
    profile: Profile;
    diet: DietPreferences;
}

function savedOf(me: MeDto): Saved {
    const { name, color, language, border_style, border_texture, border_effect } = me;
    const { meat, vegetarian, vegan, fish, gluten, histamine, fructose, lactose } = me;
    return {
        profile: { name, color, language, border_style, border_texture, border_effect },
        diet: { meat, vegetarian, vegan, fish, gluten, histamine, fructose, lactose },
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

    function changeFrame(frame: FrameChoice) {
        setProfile((current) => (current ? { ...current, ...frame } : current));
    }

    function save() {
        if (!dirty || saving || !profile || !saved) return;
        setSaving(true);
        // Unchanged fields stay out: a name or color stored before the backend's limits would refuse the save.
        // The backend stores the diet with its hierarchy applied; send what it will keep.
        void updateMe({ ...changed(profile, saved.profile), ...normalizeDiet(diet) })
            .then((updated) => {
                setUser(updated);
                void report({ type: "profileChanged", userId: updated.id });
                message.success(t("common.saved"));
            })
            .catch((e: unknown) => {
                console.error("Failed to save user settings:", e);
                message.error(t("settings.saveFailed"));
            })
            .finally(() => setSaving(false));
    }

    return { me, loading: me === null, saving, profile, diet, dirty, change, changeFrame, setChecked, save };
}
