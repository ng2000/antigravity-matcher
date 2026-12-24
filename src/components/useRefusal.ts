"use client";

import { useState } from "react";
import { messageOf, RequestError } from "@/lib/client";
import { focusFirstError } from "./member/BirthDetails";

/** A server refusal in a staff form: under the box it names when the form has it, above the button otherwise. */
export function useRefusal(boxes: readonly string[]) {
  const [refusal, setRefusal] = useState({ message: "", field: "" });
  const shownUnder = boxes.includes(refusal.field);
  return {
    error: refusal.message,
    under: (box: string) => (refusal.field === box ? refusal.message : undefined),
    above: shownUnder ? "" : refusal.message,
    fail(err: unknown, form: HTMLElement | null) {
      setRefusal({ message: messageOf(err), field: err instanceof RequestError ? err.field ?? "" : "" });
      focusFirstError(form);
    },
    clear: () => setRefusal({ message: "", field: "" }),
  };
}
