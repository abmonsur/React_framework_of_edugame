import { expect, it } from "vitest";
import { relationshipStatus, reviewLayout, scoredSegments, type ReviewScore } from "./reviewLayout";

const pair = {a:"a",b:"b",id:"0",pair:"ab",eventId:"walk",students:[],count:0};
const a = {id:"a",left:"110px",top:"210px"};
const b = {id:"b",left:"710px",top:"510px"};

it("keeps submitted relative positions and straight midpoint routes",()=>{
  const {nodes,paths}=reviewLayout([a,b],[pair]);
  expect(nodes.get("b")!.left-nodes.get("a")!.left).toBe(600);
  expect(nodes.get("b")!.top-nodes.get("a")!.top).toBe(300);
  const {line,label}=paths.get("0")!;
  expect(label.left+label.width/2).toBeCloseTo((line.x1+line.x2)/2);
  expect(label.top+label.height/2).toBeCloseTo((line.y1+line.y2)/2);
});

it("separates overlapping cards and keeps only one copy of each endpoint",()=>{
  const {nodes,paths}=reviewLayout([a,{...a,id:"b"}],[pair,{...pair,id:"1",eventId:"run"}]);
  expect(nodes.size).toBe(2);
  expect(paths.size).toBe(2);
  expect(Math.abs(paths.get("0")!.label.top-paths.get("1")!.label.top)).toBeGreaterThan(98);
});

it.each([
  [true,true,"Correct"],[true,false,"Partial"],[false,true,"Partial"],[false,false,"Incorrect"],
] as const)("matches %s and %s to the right endpoint in either orientation",(first,second,status)=>{
  const edge:ReviewScore["connections"][number] = {...pair,action:"walk",correct:first && second,
    endpoints:[first,second],focusIds:[]};
  expect(relationshipStatus(edge)).toBe(status);
  for (const pieces of [[a,b],[{...a,left:"750px"},b],[{id:"a"},{id:"b"}]]) {
    const {nodes,paths}=reviewLayout(pieces,[pair]);
    const {line}=paths.get("0")!;
    const rect=nodes.get("a")!;
    for (const route of [line,{x1:line.x2,y1:line.y2,x2:line.x1,y2:line.y1}]) {
      const halves=scoredSegments(route,rect,edge);
      for (const [i,id] of ["a","b"].entries()) {
        const node=nodes.get(id)!;
        const half=halves.find(h=>Math.abs(h.x1-node.left-node.width/2)<=node.width/2+.01 &&
          Math.abs(h.y1-node.top-node.height/2)<=node.height/2+.01)!;
        expect(half.correct).toBe(i?second:first);
        expect(half.x2).toBeCloseTo((line.x1+line.x2)/2);
        expect(half.y2).toBeCloseTo((line.y1+line.y2)/2);
      }
    }
  }
});
