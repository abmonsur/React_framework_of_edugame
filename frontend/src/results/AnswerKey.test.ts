import { expect, it } from "vitest";
import { answerKey } from "./AnswerKey";
import type { ResultsGame } from "./types";

it("compares each submitted pair and retains unsubmitted context without pairing unrelated endpoints",()=>{
  const edge=(target:string,label:string,source="e:action")=>({source,target,label});
  const game={
    nodes:["A","B","C","D","E","F"].map(id=>({id,label:id})),
    puzzleData:{events:[{id:"e",trigger:"reads"},{id:"f",trigger:"runs"}]},
    scoring:{phase2:{edgeAnalyses:[
      {edge:edge("A","does"),status:"correct"},{edge:edge("X","acts on"),status:"incorrect"},
      {edge:edge("C","happens at"),status:"correct"}],
      missingEdges:[edge("D","happens when"),edge("B","acts on"),edge("E","does","f:action"),
        edge("F","acts on","f:action")].map(edge=>({edge}))}},
    collaborativeReview:{nodes:["A","X","C"].map(id=>({id,label:id})),analysisIndexes:[[0,1],[0,2]],
      connections:[{a:"A",b:"X",action:"reads",eventId:"e",endpoints:[true,false]},
        {a:"A",b:"C",action:"reads",eventId:"e",endpoints:[true,true]}]},
  } as unknown as ResultsGame;
  const {comparisons,absent}=answerKey(game);
  expect(comparisons.map(c=>c.expected)).toEqual([["A — reads — B"],["A — reads — C"]]);
  expect(comparisons.map(c=>c.edge.status)).toEqual(["Incorrect","Correct"]);
  expect(comparisons[0].edge.endpoints).toEqual([true,false]);
  expect(absent).toEqual(["A — reads — D","E — runs — F"]);
});

it("keeps context assignments independent and never invents a location-to-time solution",()=>{
  const assignment=(target:string,label:string)=>({edge:{source:"e:action",target,label},status:"correct"});
  const game={
    nodes:["Ana","Rome","Friday"].map(id=>({id,label:id})),
    puzzleData:{events:[{id:"e",trigger:"arrives"}]},
    scoring:{phase2:{edgeAnalyses:[assignment("Rome","happens at"),assignment("Friday","happens when")],
      missingEdges:[assignment("Ana","does")]}},
    collaborativeReview:{nodes:["Rome","Friday"].map(id=>({id,label:id})),analysisIndexes:[[0,1]],
      connections:[{a:"Rome",b:"Friday",action:"arrives",eventId:"e",endpoints:[true,true]}]},
  } as unknown as ResultsGame;
  const {comparisons}=answerKey(game);
  expect(comparisons[0].expected).toEqual(["Ana — arrives — Rome","Ana — arrives — Friday"]);
  expect(comparisons[0].edge.status).toBe("Correct");
});

it("distinguishes repeated actions and keeps all matching alternatives in the comparison",()=>{
  const edge=(event:string,target:string,label:string)=>({source:event+":action",target,label});
  const game={
    nodes:["A","B","C","D","E"].map(id=>({id,label:id})),
    puzzleData:{events:[{id:"second",order:1,trigger:"uses"},{id:"first",order:0,trigger:"uses"}]},
    scoring:{phase2:{edgeAnalyses:[
      {edge:edge("first","A","does"),status:"correct"},
      {edge:edge("first","X","acts on"),status:"incorrect"}],
      missingEdges:[edge("first","B","acts on"),edge("first","C","acts on"),
        edge("second","D","does"),edge("second","E","acts on")].map(edge=>({edge}))}},
    collaborativeReview:{nodes:["A","X"].map(id=>({id,label:id})),analysisIndexes:[[0,1]],
      connections:[{a:"A",b:"X",action:"uses",eventId:"first",endpoints:[true,false]}]},
  } as unknown as ResultsGame;
  const {comparisons,absent,actions}=answerKey(game);
  expect(actions.get("first")).toBe("uses (Event 1)");
  expect(comparisons[0].expected).toEqual(["A — uses (Event 1) — B","A — uses (Event 1) — C"]);
  expect(absent).toEqual(["D — uses (Event 2) — E"]);
});
