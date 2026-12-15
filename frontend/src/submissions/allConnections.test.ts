import { describe, expect, it } from "vitest";
import { aggregate, visibleConnections } from "./allConnections";
import { layoutConnections } from "./allLayout";
import type { Submission } from "./types";

function submission(playerId:string, ...answers:string[][]):Submission {
  const placements = answers.flatMap(([eventId,...ids]) => ids.map((pieceId,i) => {
    const role = ["agent","patient","location","time"][i];
    const slotId = eventId+":"+role;
    return {eventId,pieceId,slotId,mode:"connected",slot:{slotId,role,label:role,relation:""},
      piece:{value:"identical display text",role,label:role}};
  }));
  return {id:playerId,playerId,placements,color:"#123456",edges:[],type:"proposal",label:playerId,meta:"",
    proposal:{id:playerId,playerId,createdAt:"",status:"submitted",change:{action:"batch"},metadata:{type:"puzzle-board"}}};
}
const make = (...subs:Submission[]) => aggregate(subs,id=>id);
const same = ["generate","system","electricity"];
const reversed = ["generate","electricity","system"];
const other = ["deliver","system","electricity"];
const branch = ["generate","system","heat"];

describe("All Submissions",()=>{
  it("merges identical answers in either order with distinct attribution and no mutations",()=>{
    const maya = submission("Maya",same,same);
    const before = structuredClone(maya);
    const graph = make(maya,submission("Liam",same),submission("Zoe",reversed),maya);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0].count).toBe(3);
    expect(graph.edges[0].students.map(s=>s.name)).toEqual(["Maya","Liam","Zoe"]);
    expect(graph.metrics).toEqual({players:3,unique:1,shared:1,variations:0});
    expect(maya).toEqual(before);
  });
  it("uses IDs, not display strings, and separates variations from shared nodes",()=>{
    const g = make(submission("Maya",same),submission("Liam",other),submission("Zoe",branch));
    expect(g.metrics).toEqual({players:3,unique:3,shared:0,variations:1});
    expect(g.nodes.size).toBe(3);
    expect(g.edges.filter(e=>e.eventId==="generate")).toHaveLength(2);
    expect(layoutConnections(g.edges).nodes.size).toBe(3);
  });
  it("recounts attribution and relationships after filtering without changing totals",()=>{
    const g = make(submission("Maya",same),submission("Liam",reversed),submission("Zoe",other));
    const show = (excluded:string[],mode:Parameters<typeof visibleConnections>[2]) => visibleConnections(g.edges,new Set(excluded),mode);
    expect(show([],"Shared Connections")).toHaveLength(1);
    expect(show(["Maya"],"Shared Connections")).toHaveLength(0);
    expect(show(["Maya"],"Relationship Variations")).toHaveLength(2);
    expect(show(["Zoe"],"Relationship Variations")).toHaveLength(0);
    expect(show(["Maya","Zoe"],"All Connections")[0].students.map(s=>s.id)).toEqual(["Liam"]);
    expect(show(["Maya","Zoe","Liam"],"All Connections")).toEqual([]);
    expect(g.metrics).toEqual({players:3,unique:2,shared:1,variations:1});
  });
  it("counts empty submissions without inventing endpoints",()=>{
    expect(make().metrics.players).toBe(0);
    const g = make(submission("Maya"),submission("Liam",["generate","system"]));
    expect(g.metrics).toEqual({players:2,unique:0,shared:0,variations:0});
    expect(g.incomplete).toBe(1);
    expect(layoutConnections(g.edges).nodes.size).toBe(0);
  });
  it("packs disconnected graphs deterministically and separates parallel labels",()=>{
    const g = make(submission("A",same,other,["use","system","electricity"],["read","person","book"]),submission("B",branch));
    const layout = layoutConnections(g.edges);
    expect(layout).toEqual(layoutConnections([...g.edges].reverse()));
    expect(layout.nodes.size).toBe(5);
    const boxes = [...layout.nodes.values(),...[...layout.paths.values()].map(p=>p.label)];
    for (const [i,r] of boxes.entries()) {
      expect(r.left>=0 && r.top>=0 && r.left+r.width<=layout.width && r.top+r.height<=layout.height).toBe(true);
      for (const b of boxes.slice(i+1)) expect(r.left+r.width<=b.left || b.left+b.width<=r.left ||
        r.top+r.height<=b.top || b.top+b.height<=r.top).toBe(true);
    }
    const slopes = new Set(g.edges.filter(e=>e.a==="electricity").map(e=>{
      const {line:l,label:r}=layout.paths.get(e.id)!;
      expect(r.left+r.width/2).toBeCloseTo((l.x1+l.x2)/2);
      expect(r.top+r.height/2).toBeCloseTo((l.y1+l.y2)/2);
      return (l.y2-l.y1)/(l.x2-l.x1);
    }));
    expect(slopes.size).toBe(1);
  });
  it("keeps larger classrooms and high-degree nodes deduplicated",()=>{
    const g = make(...Array.from({length:32},(_,i)=>submission("p"+i,same,["e"+i,"system","n"+i])));
    const layout = layoutConnections(g.edges);
    expect(layout.nodes.size).toBe(34);
    expect(layout.paths.size).toBe(33);
    expect(g.edges.find(e=>e.eventId==="generate")?.count).toBe(32);
  });
});

describe("branch layout", () => {
  function verify(edges: ReturnType<typeof make>["edges"]) {
    const layout = layoutConnections(edges);
    expect(layout).toEqual(layoutConnections([...edges].reverse()));
    const boxes = [...layout.nodes.values(), ...[...layout.paths.values()].map(p => p.label)];
    for (const [i,r] of boxes.entries()) {
      for (const b of boxes.slice(i+1)) {
        expect(r.left+r.width<=b.left || b.left+b.width<=r.left ||
          r.top+r.height<=b.top || b.top+b.height<=r.top).toBe(true);
      }
    }
    for (const {label,line} of layout.paths.values()) {
      expect(label.left+label.width/2).toBeCloseTo((line.x1+line.x2)/2);
      expect(label.top+label.height/2).toBeCloseTo((line.y1+line.y2)/2);
    }
    return layout;
  }
  it.each([3,5,10,30])("spreads %i student branches around a shared node", n => {
    const g = make(...Array.from({length:n},(_,i)=>submission("student"+i,["monitor","hub","n"+i])));
    const {nodes,paths} = verify(g.edges);
    expect(nodes.size).toBe(n+1);
    expect(paths.size).toBe(n);
    const hub = nodes.get("hub")!;
    const cards = [...nodes.values()];
    expect(cards.some(r=>r.left<hub.left) && cards.some(r=>r.left>hub.left)).toBe(true);
    expect(cards.some(r=>r.top<hub.top) && cards.some(r=>r.top>hub.top)).toBe(true);
    if (n>=5) {
      const lines=[...paths.values()].map(p=>p.line);
      expect(lines.some(l=>l.x1===l.x2)).toBe(true);
      expect(lines.some(l=>l.y1===l.y2)).toBe(true);
      expect(lines.some(l=>l.x1!==l.x2 && l.y1!==l.y2)).toBe(true);
    }
  });
  it("keeps shared hubs, a cycle, parallel events and a disconnected pair distinct",()=>{
    const g = make(submission("a",["1","a","b"],["2","b","c"],["3","c","d"],["4","d","a"]),
      submission("b",["5","a","b"],["6","a","e"],["7","b","f"],["8","x","y"]));
    const layout=verify(g.edges);
    expect(layout.nodes.size).toBe(8);
    expect(layout.paths.size).toBe(8);
  });
});

it.each([false,true])("wraps a long connected sequence into two dimensions (cycle %s)",cycle=>{
  const answers = Array.from({length:30},(_,i)=>["event"+i,"node"+i,"node"+(cycle ? (i+1)%30 : i+1)]);
  const graph = make(submission("A",...answers));
  const layout = layoutConnections(graph.edges);
  expect(layout.paths.size).toBe(30);
  expect(layout.width).toBeLessThan(6000);
  expect(layout.height).toBeGreaterThan(500);
});
