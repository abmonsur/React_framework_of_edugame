export function HighlightGuide({ open, close, idPrefix = "reactHighlightGuide" }: { open: boolean; close(): void; idPrefix?: string }) { return <><aside id={`${idPrefix}Panel`} className="mp-highlight-guide" aria-labelledby={`${idPrefix}Title`} hidden={!open}>
                  <div className="mp-highlight-guide-heading">
                    <div>
                      <h4 id={`${idPrefix}Title`}>Highlight guide</h4>
                      <span>Collaborative Construction</span>
                    </div>
                    <button id={`${idPrefix}CloseButton`} type="button" className="secondary" onClick={() => close()}>Close</button>
                  </div>
                  <div className="mp-highlight-guide-body">
                    <section>
                      <h5>Node states</h5>
                      <ul className="mp-highlight-list">
                        <li>
                          <span className="mp-highlight-sample owned"></span>
                          <div>
                            <strong>Owned node</strong>
                            <p>Light green fill means the node is assigned to you. Ownership identifies which story pieces are yours, but it does not by itself make a move executable.</p>
                          </div>
                        </li>
                        <li>
                          <span className="mp-highlight-sample selected"></span>
                          <div>
                            <strong>Selected node</strong>
                            <p>A solid outline appears after you click a node. The panel below the graph then lists current shared edges, proposal edges, and board edges that touch that node.</p>
                          </div>
                        </li>
                        <li>
                          <span className="mp-highlight-sample actionable"></span>
                          <div>
                            <strong>Actionable node</strong>
                            <p>A green ring means the node is connected to one of your available candidate moves. Candidate moves come from your submitted proposal and, for puzzle games, from your current board.</p>
                          </div>
                        </li>
                        <li>
                          <span className="mp-highlight-sample dimmed"></span>
                          <div>
                            <strong>Dimmed node</strong>
                            <p>Other nodes fade when the graph has actionable areas. This keeps attention on event clusters where you can probably make the next construction move.</p>
                          </div>
                        </li>
                      </ul>
                    </section>
                    <section>
                      <h5>What counts as available</h5>
                      <p>A connection is highlighted only when it has a source, target, and relationship label, both endpoints exist on the puzzle board, and that exact labeled edge is not already on the puzzle board.</p>
                      <p>The highlight is a guide, not permission by itself. The Execute button appears only on your turn, and the server checks turn order again before accepting the move.</p>
                    </section>
                    <section>
                      <h5>After construction</h5>
                      <p>In Scoring and Discussion, highlights change meaning: focused discussion nodes grow slightly, unrelated nodes and edges fade, correct edges turn green, and incorrect or reversed edges turn red and dashed.</p>
                    </section>
                  </div>
                </aside></>; }
