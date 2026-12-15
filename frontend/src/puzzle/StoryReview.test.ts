import { expect, it } from "vitest";
import { reviewPairs } from "./StoryReview";
import { submittedPieces, groupedAnswers } from "../submissions/SubmissionGraph";

it("keeps all solution arguments in order without mutating the source", () => {
  const pieces = ["location","time","agent","patient"].map(role => ({id:role,value:role,role}));
  expect(reviewPairs(pieces).map(({first,second}) => [first.id,second?.id])).toEqual([
    ["agent","patient"],["agent","location"],["agent","time"],
  ]);
  expect(pieces[0].id).toBe("location");
  expect(reviewPairs(pieces.slice(0,1))[0].second).toBeUndefined();
});

it("uses the student's submitted values and ignores empty solution slots", () => {
  const slot = {slotId:"e:agent",role:"agent",label:"Agent",relation:"does",expectedValue:"Ana"};
  const pieces = submittedPieces({id:"e",trigger:"runs",order:0,slots:[
    {...slot,filled:true,connectedPieceId:"x",placedValue:"Ben"},
    {...slot,filled:false,placedArgumentId:"y"},
  ]});
  expect(pieces).toEqual([{id:"x",value:"Ben",role:"agent"}]);
});

it("keeps conflicting proposals separate and combines matching answers", () => {
  const group = (id:string,role:string,players:string[]) => ({
    slotId:role,pieceId:id,eventId:"e",mode:"connected",key:id,
    slot:{role,slotId:role,label:role,relation:""},piece:{role,label:role,value:id},
    contributors:players.map(id => ({id,playerId:id,proposalId:id,label:id,color:"red"})),
  });
  const answers = groupedAnswers([group("Ana","agent",["1","2","3"]),group("apple","patient",["1","3"]),group("pear","patient",["2"])]);
  expect(answers.map(a => [a.pieces.map(p => p.id),a.contributors.map(c => c.id)])).toEqual([
    [["Ana","apple"],["1","3"]],[["Ana","pear"],["2"]],
  ]);
});
