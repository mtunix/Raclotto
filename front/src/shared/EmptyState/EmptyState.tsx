import type { ReactNode } from "react";
import "./EmptyState.css";

/** What a place shows while it has nothing yet: what is missing, and the step that changes it. */
export function EmptyState({ icon, title, action, compact = false }: {
    icon: ReactNode;
    title: ReactNode;
    action?: ReactNode;
    /** Inside a card next to others, rather than as the page's content. */
    compact?: boolean;
}) {
    return (
        <div className={compact ? "empty-state empty-state-compact" : "empty-state"}>
            <span className="empty-state-mark" aria-hidden>{icon}</span>
            <p className="empty-state-title">{title}</p>
            {action}
        </div>
    );
}
