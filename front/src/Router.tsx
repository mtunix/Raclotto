import {createBrowserRouter, Navigate, ScrollRestoration} from "react-router";
import ErrorPage from "./shared/ErrorPage/ErrorPage";
import {lazyPage} from "./shared/ErrorPage/lazyPage";
import App from "./App";
import {StartScreen} from "./shared/StartScreen/StartScreen";
import {MainScreen} from "./shared/MainScreen/MainScreen";
import {LoginView} from "./features/auth/components/LoginView";
import {ProtectedRoute} from "./features/auth/components/ProtectedRoute";
import {SessionLayout} from "./shared/SessionLayout";
import {LoadingPage} from "./shared/Loading/Loading";

export const RaclottoRouter = createBrowserRouter([
    {
        path: "/",
        // Another page starts at its top, Back returns to where one was. A change of the query keeps the place only with
        // `preventScrollReset`.
        element: <><ScrollRestoration/><App/></>,
        errorElement: <ErrorPage/>,
        // Shown while the first page's code loads; the feature pages are split out of the main bundle.
        hydrateFallbackElement: <LoadingPage/>,
        children: [
            {
                path: "login",
                element: <LoginView/>,
                errorElement: <ErrorPage/>,
            },
            {
                path: "register",
                lazy: lazyPage(async () => (await import("./features/auth/components/RegisterView")).RegisterView),
                errorElement: <ErrorPage/>,
            },
            {
                path: "join/:code",
                lazy: lazyPage(async () => (await import("./features/auth/components/JoinView")).JoinView),
                errorElement: <ErrorPage/>,
            },
            {
                path: "tv",
                lazy: lazyPage(async () => (await import("./features/display/TvView")).TvView),
                errorElement: <ErrorPage/>,
            },
            {
                path: "rules",
                lazy: lazyPage(async () => (await import("./shared/Rules/RulesView")).RulesView),
                errorElement: <ErrorPage/>,
            },
            {
                path: "recap/:sessionKey",
                lazy: lazyPage(async () => {
                    const {RecapView} = await import("./features/recap/RecapView");
                    return () => <ProtectedRoute><RecapView/></ProtectedRoute>;
                }),
                errorElement: <ErrorPage/>,
            },
            {
                path: "recap/:sessionKey/me",
                lazy: lazyPage(async () => {
                    const {PersonalRecapView} = await import("./features/recap/story/PersonalRecapView");
                    return () => <ProtectedRoute><PersonalRecapView/></ProtectedRoute>;
                }),
                errorElement: <ErrorPage/>,
            },
            {
                path: "",
                element: (
                    <ProtectedRoute>
                        <StartScreen/>
                    </ProtectedRoute>
                ),
                errorElement: <ErrorPage/>,
            },
            {
                path: ":sessionId",
                element: (
                    <ProtectedRoute>
                        <SessionLayout/>
                    </ProtectedRoute>
                ),
                errorElement: <ErrorPage/>,
                children: [
                    {
                        element: <MainScreen/>,
                        errorElement: <ErrorPage/>,
                        children: [
                            {
                                index: true,
                                element: <Navigate to="generate" replace/>,
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "dashboard",
                                lazy: lazyPage(async () => (await import("./features/dashboard/components/Dashboard")).Dashboard),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "generate",
                                lazy: lazyPage(async () => (await import("./features/generation/GenerateView/GenerateView")).GenerateView),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "history",
                                lazy: lazyPage(async () => (await import("./features/history/components/HistoryView")).HistoryView),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "add",
                                lazy: lazyPage(async () => (await import("./features/ingredients/components/KitchenManagement")).KitchenManagement),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "settings",
                                lazy: lazyPage(async () => (await import("./features/settings/SettingsView")).SettingsView),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "achievements",
                                lazy: lazyPage(async () => (await import("./features/achievements/AchievementView")).AchievementView),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "bingo",
                                lazy: lazyPage(async () => (await import("./features/bingo/BingoView")).BingoView),
                                errorElement: <ErrorPage/>,
                            },
                            {
                                path: "profile/:userId?",
                                lazy: lazyPage(async () => (await import("./features/profile/ProfileView")).ProfileView),
                                errorElement: <ErrorPage/>,
                            },
                        ]
                    }
                ]
            }
        ]
    }
])