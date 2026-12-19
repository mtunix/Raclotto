import { createPreparationType, deletePreparationType } from "../../api/generated/endpoints/preparation-type/preparation-type";
import type { PrepTypeDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

/** A default type belongs to no session: an admin's to change, never deleted from a session's kitchen. */
export function isDefaultPreparationType(type: PrepTypeDto): boolean {
  return type.session_id === null;
}

/** A session's own preparation types, each change reported. */
export const preparationTypes = {
  add(sessionKey: string, name: string): Promise<PrepTypeDto> {
    return createPreparationType({ name: name.trim() }, { session_key: sessionKey }).then((type) => {
      void report({ type: "preparationTypesChanged", sessionKey });
      return type;
    });
  },

  remove(sessionKey: string, type: PrepTypeDto): Promise<void> {
    if (isDefaultPreparationType(type)) return Promise.reject(new Error("A default preparation type stays"));
    return deletePreparationType(type.id).then(() => {
      void report({ type: "preparationTypesChanged", sessionKey });
    });
  },
};
