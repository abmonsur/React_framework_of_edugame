import { createContext, useContext } from "react";
import type { SubmissionReference } from "./types";
export const SubmissionReferenceContext = createContext<SubmissionReference | null>(null);
export function useSubmissionReference() { const value = useContext(SubmissionReferenceContext); if (!value)
    throw new Error("Submission data is unavailable."); return value; }
