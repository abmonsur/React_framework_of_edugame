import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TeacherResults } from "./ResultsPanel";
import type { FinalResults } from "./types";

const results: FinalResults = {
  phase2Accuracy: { f1: .4 },
  finalGraphAccuracy: { f1: .8 },
  correctionPoints: 7,
  hintPenalties: 3,
  teamScore: 84,
  individualParticipation: [{
    user: { id: "student-1", username: "maya", role: "student" },
    badges: [{ key: "sharpReader", label: "Sharp Reader", icon: "📖" }],
    profile: { strength: { key: "reading", label: "Reading", text: "You built an accurate first graph." } },
  }],
  badges: {
    sharpReader: { key: "sharpReader", label: "Sharp Reader", description: "Accurate first graph", metric: 1, winners: [{ id: "student-1", username: "maya", role: "student" }] },
    fixer: { key: "fixer", label: "Fixer", description: "Accurate corrections", metric: 0, winners: [] },
  },
};

describe("final results badge visibility", () => {
  it("shows a student only the badges they earned", () => {
    const html = renderToStaticMarkup(<TeacherResults results={results} userId="student-1" teacher={false} />);
    expect(html).toContain("Sharp Reader");
    expect(html).not.toContain("Fixer");
    expect(html).not.toContain("mp-badge-board");
  });

  it("keeps the class badge board in the teacher view", () => {
    const html = renderToStaticMarkup(<TeacherResults results={results} teacher />);
    expect(html).toContain("Sharp Reader");
    expect(html).toContain("Fixer");
    expect(html).toContain("mp-badge-board");
  });
});
