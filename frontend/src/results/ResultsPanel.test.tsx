import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CollaborativeResults } from "./CollaborativeResults";
import type { ReviewScore } from "./reviewLayout";
import type { ResultsGame } from "./types";
import { ScorePanel, TeacherResults } from "./ResultsPanel";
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

describe.each(["scoring_discussion", "corrections"])("%s connection review", phase => {
  it.each([true,false])("keeps assignment credit separate from relationship colors (teacher=%s)", teacher => {
    const score: ReviewScore = {
      assignments:true, correctEdgeCount:3, precision:.75, recall:.75, f1:.75,
      connections:[
        {a:"a",b:"b",eventId:"e",action:"deliver",correct:false,endpoints:[true,false]},
        {a:"a",b:"c",eventId:"f",action:"use",correct:true,endpoints:[true,true]},
      ],
    };
    const nodes = ["a","b","c"].map(id=>({id,label:id}));
    const game = {id:"game",phase,nodes,collaborativeReview:{...score,nodes,scenes:[]},
      discussion:{leaderUserId:"user",focusEventId:"e",connectionIndex:0}} as unknown as ResultsGame;
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(<>
      <ScorePanel score={score} review={score}/>
      <CollaborativeResults game={game} userId="user" teacher={teacher} score={score}/>
    </>);
    expect(root.querySelector("#mpScoringSummary")?.textContent).toContain("3Correct assignments");
    expect(root.querySelector(".review-counts")?.textContent).toBe("1 correct1 incorrect");
    expect([...root.querySelectorAll(".review-filters button")].map(b=>b.textContent)).toEqual(["All","Correct","Incorrect"]);
    expect([...root.querySelectorAll(".story-line g")].map(g=>
      [...g.querySelectorAll('line:not([stroke="transparent"])')].map(l=>l.getAttribute("stroke"))
    )).toEqual([["#b42318","#b42318"],["#147342","#147342"]]);
    expect(root.textContent).not.toMatch(/discussion|discussing|discuss this|partial|1\/2/i);
    expect(root.querySelector('[data-dim="true"]')).toBeNull();
  });
});
