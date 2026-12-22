// Run from the repo root with node scripts/check-corrections.cjs.
// The classroom and all three accounts live only in memory.
require("tsx/cjs");
const {chromium,expect}=require("@playwright/test");
const http=require("node:http");
const {Server}=require("socket.io");
const {engine,gameDataFromZip,projectRoot}=require("../backend/src/services/legacy-engine.ts");
const {GameStore,MemoryStoreRepository}=require("../backend/src/services/store.ts");
const {createApplication}=require("../backend/src/app.ts");
const {installGameSockets}=require("../backend/src/sockets/game.ts");
const data=engine.createEmptyStore();
engine.seedSampleStore(data);
const store=new GameStore(data,new MemoryStoreRepository());
const game=engine.requireGame(data,data.metadata.sampleGameId);
game.argumentModelVersion=2;
engine.importGameData(data,game.id,game.teacherId,{story:"Ada carries a basket. Ben opens the gate.",events:[
  {id:"event-1",trigger:"carries",agent:["Ada"],patient:["basket"],order:0},
  {id:"event-2",trigger:"opens",agent:["Ben"],patient:["gate"],order:1},
  {id:"event-3",trigger:"sees",agent:["Ben"],patient:["basket"],order:2},
  {id:"event-4",trigger:"meets",agent:["Ada"],patient:["Ben"],order:3},
]});
game.players=game.players.slice(0,2);
const [a,b]=game.players;
const phase=name=>engine.setGamePhase(data,game.id,game.teacherId,name);
phase("collaborative_construction");
const ids=game.puzzleData.semanticArguments.slice(0,3).map(p=>p.id);
const server=http.createServer(), io=new Server(server), errors=[];
server.on("request",createApplication({engine,gameDataFromZip,store,frontendOrigin:"*",projectRoot,io}));
installGameSockets(io,engine,store);
let vite,browser;
async function actor(id) {
  const page=await browser.newPage({viewport:{width:1600,height:1500}});
  page.setDefaultTimeout(8000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(({token,id,gameId})=>{
    sessionStorage.setItem("mpToken",token);
    for(const phase of ["collaborative_construction","scoring_discussion","corrections","final_results"]) for(const key of ["phase-tutorial","phase-piece"])
      localStorage.setItem("mosaic:"+key+":"+id+":"+gameId+":"+phase,"seen");
  },{token:engine.createAuthSession(data,id).token,id,gameId:game.id});
  await page.goto(vite.resolvedUrls.local[0]+"games/"+game.id);
  return page;
}
async function drag(page,source,target,offset) {
  await target.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  const from=await source.boundingBox(),to=await target.boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(to.x+(offset?.x??to.width/2),to.y+(offset?.y??to.height/2),{steps:16});
  await page.mouse.up();
}
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const api="http://127.0.0.1:"+server.address().port;
  vite=await (await import("vite")).createServer({root:"frontend",server:{host:"127.0.0.1",port:0,
    proxy:{"/api":api,"/socket.io":{target:api,ws:true}}}});
  await vite.listen();
  browser=await chromium.launch();
  const [teacher,maya,liam]=await Promise.all([game.teacherId,a,b].map(actor));
  const board=p=>p.locator('#reactSharedPuzzleBoard');
  const turn=p=>expect(p.locator('#reactTurnSummary')).toContainText('Your turn');
  const node=(p,i)=>board(p).locator('[data-argument-id="'+ids[i]+'"]');
  const add=(p,i,x,y)=>drag(p,p.locator('#reactSharedArgumentColumn [data-argument-id="'+ids[i]+'"]'),
    p.locator('#reactSharedGraphViewport'),{x,y});
  const event=(p,n)=>board(p).locator('.story-midpoint[data-event-id="event-'+n+'"]');
  const empty=p=>board(p).locator('.story-midpoint:not([data-event-id])');
  const assign=(p,n)=>drag(p,p.locator('#reactSharedEventColumn [data-event-id="event-'+n+'"]'),empty(p));
  async function connect(p,i,j) {
    await node(p,i).click(); await node(p,j).click();
    await expect(empty(p)).toHaveCount(1);
  }
  const tray=(p,n)=>p.locator('#reactSharedEventColumn [data-event-id="event-'+n+'"]');
  async function remove(p,n) {
    const circle=event(p,n), button=circle.getByRole('button',{name:/Remove connection/});
    await expect(button).toHaveCount(0);
    await circle.click();
    await expect(button).toBeVisible();
    await button.click();
  }
  async function checkDeletion(p,n) {
    await expect(event(p,n)).toHaveCount(0);
    await expect(tray(p,n)).toHaveCount(1);
    await expect(board(p).locator('.board-piece')).toHaveCount(3);
    await expect(board(p).locator('.story-line g')).toHaveCount(2);
    await expect(empty(p)).toHaveCount(0);
    await expect(event(p,4)).toHaveCount(1);
  }
  await turn(maya);
  await add(maya,0,70,125);
  await turn(maya);
  await add(maya,1,480,125);
  await connect(maya,0,1);
  await empty(maya).getByRole('button',{name:/Cancel connection/}).click();
  await turn(maya);
  await expect(empty(maya)).toHaveCount(0);
  await connect(maya,0,1);
  await maya.reload();
  await expect(empty(maya)).toHaveCount(1);
  await turn(maya);
  await expect(board(teacher).locator('.story-midpoint')).toHaveCount(0);
  await assign(maya,2); // intentionally incorrect
  await turn(liam);
  await expect(node(maya,0)).toBeDisabled();
  await expect(event(teacher,2)).toHaveCount(1);
  await add(liam,2,240,440);
  await connect(liam,1,2);
  await assign(liam,3);
  await turn(maya);
  await connect(maya,0,2);
  await assign(maya,4);
  await turn(liam);
  await expect(board(teacher).locator('.story-midpoint')).toHaveCount(3);
  await event(maya,3).click();
  await expect(board(maya).locator('.remove-connection')).toHaveCount(0);
  await drag(liam,node(liam,1),liam.locator('#reactSharedArgumentColumn'));
  await expect(node(liam,1)).toHaveCount(1);
  await turn(liam);
  await remove(liam,3);
  await turn(maya);
  for (const page of [teacher,maya,liam]) await checkDeletion(page,3);
  await connect(maya,1,2);
  await assign(maya,3);
  await turn(liam);
  await expect(event(teacher,3)).toHaveCount(1);
  await teacher.locator('#mpNextPhaseButton').click();
  await expect(teacher.locator('.review-list button')).toHaveCount(3);
  const scored=engine.getGameView(data,game.id,game.teacherId);
  await teacher.locator('#mpNextPhaseButton').click();
  await expect(maya.locator('#reactCorrectionsPanel')).toBeVisible();
  await turn(maya);
  await event(maya,2).click();
  await event(maya,2).locator('.release-event').click();
  await empty(maya).getByRole('button',{name:/Cancel connection/}).click();
  await turn(maya);
  await event(maya,2).click();
  await event(maya,2).locator('.release-event').click();
  await expect(empty(maya)).toHaveCount(1);
  await maya.reload();
  await turn(maya);
  await expect(empty(maya)).toHaveCount(1);
  await expect(event(teacher,2)).toHaveCount(1);
  await assign(maya,1);
  await turn(liam);
  await expect(event(teacher,1)).toHaveCount(1);
  await maya.context().setOffline(true);
  await remove(liam,3);
  await expect(board(teacher).locator('.story-midpoint')).toHaveCount(2);
  await maya.context().setOffline(false);
  await expect(board(maya).locator('.story-midpoint')).toHaveCount(2,{timeout:12000});
  await turn(maya);
  for (const p of [teacher,maya,liam]) {
    await expect(p.locator('#reactSharedEventColumn').locator('..')).not.toContainText('Earlier connections');
    await expect(p.locator('#reactSubmitCollaborativeMoveButton')).toHaveCount(0);
  }
  for (const p of [teacher,maya,liam]) await checkDeletion(p,3);
  await drag(maya,node(maya,2),maya.locator('#reactSharedArgumentColumn'));
  await turn(liam);
  for (const p of [teacher,maya,liam]) {
    await expect(board(p).locator('.board-piece')).toHaveCount(2);
    await expect(event(p,4)).toHaveCount(0);
    await expect(tray(p,4)).toHaveCount(1);
    await expect(event(p,1)).toHaveCount(1);
    await expect(empty(p)).toHaveCount(0);
  }
  for(const p of [maya,teacher]){
    await p.locator('#mpWorkspaceTabs [data-workspace-tab="results"]').click();
    await expect(p.locator('.review-list')).toContainText('opens');
    await expect(p.locator('.review-key')).toHaveCount(p===teacher?1:0);
  }
  const current=engine.getGameView(data,game.id,game.teacherId);
  for(const key of ['sharedEdges','collaborativePuzzleProgress','scoring','collaborativeReview']) expect(current[key]).toEqual(scored[key]);
  await teacher.locator('#mpNextPhaseButton').click();
  await expect(teacher.locator('#mpFinalResults')).toBeVisible();
  const final=engine.getGameView(data,game.id,game.teacherId);
  for (const p of [teacher,maya]) {
    const panel = p.locator('#mpFinalResults');
    const review = panel.getByRole('complementary',{name:'Connection review'});
    await expect(panel.locator('.review-counts')).toContainText('1 correct');
    await expect(panel.locator('.review-counts')).toContainText('0 incorrect');
    await expect(panel.locator('.review-counts')).toContainText('3 missing');
    await expect(panel.locator('.board-piece')).toHaveCount(4);
    await review.getByRole('button',{name:'Missing',exact:true}).click();
    await expect(panel.locator('.story-midpoint')).toHaveCount(3);
    await expect(panel.locator('.story-line line[stroke-dasharray]')).toHaveCount(6);
    await review.locator('.review-list button').first().click();
    await expect(panel.locator('.board-piece[data-focused="true"]')).toHaveCount(2);
    await expect(panel.locator('.story-midpoint[data-dim="true"]')).toHaveCount(2);
    await review.getByRole('button',{name:'Incorrect',exact:true}).click();
    await expect(panel.locator('.story-midpoint')).toHaveCount(0);
    await review.getByRole('button',{name:'All',exact:true}).click();
    await expect(panel.locator('.story-midpoint')).toHaveCount(4);
    await expect(panel.locator('[data-dim="true"]')).toHaveCount(0);
    await panel.getByRole('button',{name:'Fit to View'}).click();
  }
  expect(final.scoring.phase2).toEqual(scored.scoring.phase2);
  expect(final.scoring.final.correctEdgeCount).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
  console.log('PASS connection deletion, cancellation, shared endpoints, event reuse, correction turns, drag and drop, monitoring, refresh, original review and final scoring');
})().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{
  await browser?.close();
  await vite?.close();
  io.close();
});
