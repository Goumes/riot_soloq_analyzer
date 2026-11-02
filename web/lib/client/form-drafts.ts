"use client";
import { useCallback } from "react";
import { useWorkspaceState } from "./workspace";

/** Unsubmitted form text belongs to the selected account, just like saved records. */
export function useFormDraft(id: string) {
  const [drafts, setDrafts] = useWorkspaceState("forms.drafts", {});
  const capture = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      const values = Object.fromEntries(
        [...new FormData(event.currentTarget)].filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      );
      setDrafts((old) => ({ ...old, [id]: values }));
    },
    [id, setDrafts],
  );
  const clear = useCallback(() => {
    setDrafts((old) =>
      Object.fromEntries(Object.entries(old).filter(([key]) => key !== id)),
    );
  }, [id, setDrafts]);
  const update = useCallback(
    (values: Record<string, string>) =>
      setDrafts((old) => ({ ...old, [id]: { ...old[id], ...values } })),
    [id, setDrafts],
  );
  return { draft: drafts[id] || {}, capture, clear, update };
}
