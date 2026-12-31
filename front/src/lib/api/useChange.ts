import { message } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { failedStatus, failureMessage } from "./failedRequest";

/** What a change says to the user. Failures always prefer the backend's error code to `failed`. */
export interface ChangeTexts {
  /** Said when the backend sent no error code of its own (no answer, a proxy's page, a failure before the request). */
  failed: string;
  /** A toast once it worked; left out where the view shows the result itself. */
  succeeded?: string;
  /** Names the toast of a success, which then replaces the last one of that name; for what is tapped many times in a row. */
  replaces?: string;
  /** Texts that say more than the code's for this change, by status: a wrong current password's 400. */
  byStatus?: Readonly<Partial<Record<number, string>>>;
  /** Where the failure text goes instead of a toast, such as a form's error line. */
  showFailure?: (text: string) => void;
}

export interface ChangeRunner {
  /** Whether a change run here is still underway. */
  pending: boolean;
  /**
   * Runs `change`, logs a failure and tells the user how it went. Resolves to whether it worked; never rejects,
   * so the caller chains only what follows a success or a failure.
   */
  run: (change: () => Promise<unknown>, texts: ChangeTexts) => Promise<boolean>;
}

const lastToasts = new Map<string, string>();
let toasts = 0;

function succeed(content: string, replaces?: string) {
  if (replaces === undefined) {
    void message.success(content);
    return;
  }
  // A key of its own: one that takes the place of another by its key has only what is left of that one's time.
  const key = `${replaces}-${(toasts += 1)}`;
  const last = lastToasts.get(replaces);
  lastToasts.set(replaces, key);
  if (last !== undefined) message.destroy(last);
  void message.success({ content, key });
}

/** Changes the user makes from a view, told the same way everywhere. */
export function useChange(): ChangeRunner {
  const { t } = useTranslation();
  const [underway, setUnderway] = useState(0);

  function run(change: () => Promise<unknown>, texts: ChangeTexts): Promise<boolean> {
    setUnderway((count) => count + 1);
    // Sent at once; a change that throws before its request rejects like one that failed.
    return new Promise((resolve) => resolve(change()))
      .then(
        () => {
          if (texts.succeeded) succeed(texts.succeeded, texts.replaces);
          return true;
        },
        (error: unknown) => {
          const status = failedStatus(error);
          // The transport has logged a request the backend answered; anything else is logged here.
          if (status === undefined) console.error("Change failed:", error);
          const text = (status !== undefined ? texts.byStatus?.[status] : undefined) ?? failureMessage(error, t, texts.failed);
          if (texts.showFailure) texts.showFailure(text);
          else void message.error(text);
          return false;
        },
      )
      .finally(() => setUnderway((count) => count - 1));
  }

  return { pending: underway > 0, run };
}
