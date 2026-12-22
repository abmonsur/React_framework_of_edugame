"use strict";

const pairKey = (a,b) => JSON.stringify([a,b].sort());
const normalizedLabel = value => String(value || "").trim().toLowerCase().replace(/\s+/g," ");
const roles = ["agent","patient","location","time"];

function finalReview(score, {events, node, sceneFor, eventIdFor, roleFor, label}) {
  const expected = [];
  const submitted = [];
  let ambiguous = 0;
  function groupEdges(edges, direct) {
    const groups = new Map();
    for (const edge of edges) {
      const eventId = eventIdFor(edge.source);
      if (!eventId) {
        if (edge.source !== edge.target) direct.push({
          eventId:edge.id, action:edge.label, a:edge.source, b:edge.target, direct:true,
        });
      } else {
        if (!groups.has(eventId)) groups.set(eventId,[]);
        groups.get(eventId).push(edge);
      }
    }
    return groups;
  }
  const key = [...score.edgeAnalyses.filter(item=>item.status==="correct"), ...score.missingEdges];
  const solution = groupEdges(key.map(item=>item.edge),expected);
  for (const [eventId, edges] of solution) {
    const byRole = new Map();
    for (const edge of edges) {
      const role = roleFor(edge.label);
      if (!byRole.has(role)) byRole.set(role,new Set());
      byRole.get(role).add(edge.target);
    }
    const [primary,...others] = roles.filter(role=>byRole.has(role));
    // Imported stories define primary-to-context relationships in the Solution
    // Board. Assignment-only records can identify a pair only with two roles.
    const event = events.get(eventId);
    if (others.length===0 || byRole.has("") || byRole.get(primary)?.size!==1 ||
        (others.length>1 && !event?.[primary])) {
      ambiguous++;
      continue;
    }
    const [a] = byRole.get(primary);
    const action = event?.trigger || label(eventId+":action");
    const seen = new Set([a]);
    for (const role of others) {
      const targets = [...byRole.get(role)].filter(b=>!seen.has(b)).sort();
      targets.forEach(b=>seen.add(b));
      if (targets.length) expected.push({eventId,action,a,b:targets[0],targets,role});
    }
  }
  const submittedEvents = groupEdges(score.edgeAnalyses.map(item=>item.edge),submitted);
  for (const [eventId, edges] of submittedEvents) {
    if (edges.length!==2 || edges[0].target===edges[1].target) {
      ambiguous++;
      continue;
    }
    submitted.push({eventId,a:edges[0].target,b:edges[1].target,
      action:events.get(eventId)?.trigger || label(eventId+":action")});
  }

  const connections = [];
  function add(item,status) {
    const {eventId,action,a,b} = item;
    const id = JSON.stringify([status==="missing"?"expected":"submitted",eventId,pairKey(a,b),item.role]);
    connections.push({id,eventId,action,a:node(a),b:node(b),scene:sceneFor(events.get(eventId)),
      correct:status==="correct",missing:status==="missing",
      alternatives:status==="missing" ? item.targets?.slice(1).map(label) : undefined});
  }
  const used = new Set();
  for (const item of submitted) {
    const candidates = expected.filter(candidate =>
      (candidate.direct ? item.direct && normalizedLabel(candidate.action)===normalizedLabel(item.action)
        : !item.direct && candidate.eventId===item.eventId) &&
      (candidate.targets || [candidate.b]).some(b=>pairKey(candidate.a,b)===pairKey(item.a,item.b)));
    const match = candidates.find(candidate=>!used.has(candidate));
    if (match) used.add(match);
    add(item,match ? "correct" : "incorrect");
  }
  for (const item of expected) if (!used.has(item)) add(item,"missing");
  return {connections,ambiguous,assignments:solution.size>0 || submittedEvents.size>0};
}

module.exports = {finalReview};
