import { reviewPairs } from "../puzzle/StoryReview";
import { reviewEdges } from "./reviewLayout";
import type { ResultsGame } from "./types";
import type { Edge } from "../discussion/types";

const roles = new Map([["does","agent"],["acts on","patient"],["happens at","location"],["happens when","time"]]);
const role = (edge:Edge) => roles.get(edge.label.toLowerCase()) || edge.label;
const actionId = (edge:Edge) => edge.source.replace(/:action$/, "");

// Exact matches and unconsumed gold assignments reconstruct the key as scored.
// Use the Solution Board's first-argument convention, never every possible pair.
export function answerKey(game:ResultsGame) {
  const review = game.collaborativeReview!;
  const score = game.scoring?.phase2;
  const analyses = score?.edgeAnalyses || [];
  const missing = (score?.missingEdges || []).map(item => item.edge);
  const key = [...analyses.filter(a=>a.status==="correct").map(a=>a.edge), ...missing];
  const labels = new Map(game.nodes.map(n=>[n.id,n.label]));
  const name = (id:string) => labels.get(id) || id;
  const events = [...game.puzzleData?.events || []].sort((a,b)=>a.order-b.order);
  const actions = new Map(events.map((event,i) => {
    const action = event.trigger || name(event.id+":action");
    const repeated = events.some(other=>other.id!==event.id && other.trigger===action);
    return [event.id, repeated ? `${action} (Event ${i+1})` : action];
  }));
  const direct = (e:Edge) => [name(e.source),e.label,name(e.target)].join(" — ");
  const groups = new Map<string,Edge[]>();
  for (const edge of key) {
    if (!edge.source.endsWith(":action")) continue;
    const id = actionId(edge);
    const list = groups.get(id) || [];
    list.push(edge);
    groups.set(id,list);
  }
  const single:string[] = [];
  const pairs = new Map<string, {label:string; roles:string[]; missing:boolean; compared:boolean}[]>();
  for (const [id,items] of groups) {
    const action = actions.get(id) || name(id+":action");
    const pieces = items.map((e,i)=>({id:String(i),role:role(e),value:name(e.target)}));
    const expected = [];
    for (const {first,second} of reviewPairs(pieces)) {
      if (!second) {
        if (missing.includes(items[0])) single.push(action+" · "+first.value);
        continue;
      }
      const ends = [items[Number(first.id)],items[Number(second.id)]];
      expected.push({label:[first.value,action,second.value].join(" — "), roles:ends.map(role),
        missing:ends.some(e=>missing.includes(e)), compared:false});
    }
    pairs.set(id,expected);
  }

  const comparedDirect = new Set<Edge>();
  const comparisons = reviewEdges(review.nodes,review).map((edge,i) => {
    const records = review.analysisIndexes[i].map(index => analyses[index]);
    if (edge.endpoints) {
      const candidates = pairs.get(edge.eventId) || [];
      const submittedRoles = records.map(record=>role(record.edge));
      const matching = candidates.filter(pair=>pair.roles.every(r=>submittedRoles.includes(r)));
      for (const pair of matching) pair.compared = true;
      // A submission may connect two context pieces. Show the actual solution
      // pairs for that event instead of synthesizing a pair between those roles.
      return {edge,expected:(matching.length ? matching : candidates).map(pair=>pair.label)};
    }
    // Non-puzzle games grade a direct edge once.
    const record = records[0];
    const match = edge.correct ? record.edge : record.expected;
    if (match) {
      const item = missing.find(e=>e.source===match.source && e.target===match.target && e.label===match.label);
      if (item) comparedDirect.add(item);
    }
    return {edge,expected:match ? [direct(match)] : []};
  });
  const absent = [...pairs.values()].flat().filter(pair=>pair.missing && !pair.compared).map(pair=>pair.label);
  for (const item of missing) {
    if (!item.source.endsWith(":action") && !comparedDirect.has(item)) absent.push(direct(item));
  }
  return {comparisons,absent,single,actions};
}

export function AnswerKey({game}: {game:ResultsGame}) {
  const {comparisons,absent,single,actions} = answerKey(game);
  return <div className="answer-comparisons">
    {comparisons.length ? <div className="answer-scroll" tabIndex={0} role="region" aria-label="Submitted answers">
      <table>
        <thead><tr>
          <th scope="col">Submitted relationship</th>
          <th scope="col">Expected relationship</th>
          <th scope="col">Assignment score</th>
        </tr></thead>
        <tbody>{comparisons.map(({edge,expected})=><tr key={edge.id}>
          <td>{edge.endpoints ? <>
            <span data-credit={edge.endpoints[0]}>{edge.first}</span>
            {" — "}{actions.get(edge.eventId) || edge.action}{" — "}
            <span data-credit={edge.endpoints[1]}>{edge.second}</span>
          </> : edge.label}</td>
          <td>{expected.length ? expected.map((label,i)=><div key={i}>{label}</div>) : "—"}</td>
          <td>{edge.endpoints ? edge.endpoints.filter(Boolean).length+"/2" : Number(edge.correct)+"/1"}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>No complete relationships submitted.</p>}
    <details>
      <summary>Missing expected relationships ({absent.length})</summary>
      {absent.length ? <ul>{absent.map((label,i)=><li key={i}>{label}</li>)}</ul> : <p>None</p>}
      {single.length > 0 && <><h4>Unpaired expected assignments</h4>
        <ul>{single.map((label,i)=><li key={i}>{label}</li>)}</ul></>}
    </details>
  </div>;
}
