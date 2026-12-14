# How to Play MOSAIC

MOSAIC is a collaborative story-graph game. Students first interpret a story independently, then compare their ideas and build a shared graph. The class reviews the graph, corrects mistakes, and receives a final team score.

## Before the game

### Teacher

1. Sign in with a teacher account.
2. On **Home**, enter a game title, choose the SIM ZIP file, and select **Create Game**.
3. Open the game and share the **Join Code** shown at the top of the workspace.
4. Wait for the students to join. Their names appear on the **Players** tab.

### Students

1. Sign in with a student account.
2. Enter the code supplied by the teacher and select **Join Game**.
3. Open the joined game from **My Games** if it is not already open.

The teacher controls the class's progress with **Next Phase** and **Prev Phase**. Students cannot change the phase themselves.

## Phase 1: Reading

### Students

1. Open the **Reading** tab.
2. Read the story source carefully. Look for the important events, people, objects, places, and times.
3. Think about which story elements belong with each event and how the relationships should be represented.
4. Wait for the teacher to begin **Initial Proposals**.

### Teacher

1. Confirm that the story and solution board were imported correctly.
2. Share the join code and check the **Players** tab to make sure everyone has joined.
3. Give students time to read the source and explain the goal of the activity.
4. Select **Next Phase** when the class is ready.

## Phase 2: Initial Proposals

In this phase, every student builds a private interpretation. Students cannot see one another's proposals, and discussion chat is disabled.

### Students

1. Open the **Proposals** tab and review the story.
2. Add an event by selecting it from the **Events** panel.
3. Build the event's connections with cards from the **Arguments** panel:
   - Drag an argument into an event slot, or select a card and then select its target.
   - Drag a card onto the board if it should remain loose while you organize your ideas.
   - Drag a relation's **Connect** label to a card when another arrow should point to that card.
   - Use the **×** control on a connection to remove it.
4. If the game asks for evidence, select each connection and mark the supporting words or passage in the story. Every connection must have evidence before submission is enabled.
5. Use the zoom controls and scroll or pan the board as needed.
6. Select **Submit proposal** when the graph represents your interpretation.

You may continue editing and resubmit while this phase is open. Only your latest submitted puzzle proposal counts. A proposal must contain at least one placed argument and involve at least one node assigned to you.

### Teacher

1. Monitor submissions without editing students' private boards.
2. Use the teacher **Solution Board** when needed to review the imported answer.
3. Wait until everyone has submitted, then move to **Collaborative Construction**.

## Phase 3: Collaborative Construction

The class now creates one shared graph. All submissions become available through **Proposals** and **Lenses**, and discussion chat is enabled.

### Everyone

1. Use **Proposals** to inspect individual submissions.
2. Use **Lenses** to compare contributors, events, sources, and alternative connections.
3. Discuss disagreements and evidence in the **Discussion** chat.
4. Open **Collaborative Construct** to see the shared board and whose turn it is.

### Students

Turns follow a round-robin order. When the badge says it is your turn:

1. Add or change one connection on the shared puzzle board.
2. Check that the event, argument, direction, and relationship match the story evidence.
3. Select **Submit move**. The accepted connection is added to the shared graph and the turn passes to the next student.

If the latest accepted move needs to be taken back, use **Undo last move** and confirm the prompt. Watch **Recent Moves** and the status message to make sure you are working from the latest shared board.

### Teacher

Guide the discussion and help students compare evidence. The teacher can use **Reset Board** to return the entire collaborative board to its initial state; this also restarts construction progress and turn order.

When the class is satisfied with the shared graph, move to **Scoring and Discussion**.

## Phase 4: Scoring and Discussion

The shared graph is now read-only. The game compares it with the teacher's solution, while chat remains available.

### Everyone

1. Open **Results** to review precision, recall, F1, and the number of correct connections.
2. Examine the prioritized issue cards. Issues can include a reversed connection, a wrong relationship label, an incorrect connection, or a missing connection.
3. Discuss why each connection was chosen and what the story evidence supports.
4. Use **Focus graph** to bring a discussion item into focus. The teacher or assigned discussion leader can change the focused item.

### Teacher

Assign a student discussion leader when useful, guide the review, and advance after the class has discussed the scoring issues.

## Phase 5: Corrections

Students take round-robin turns correcting the shared graph. A proposed correction is not applied until every student who owns an affected node has approved it.

### Students

1. Open the **Corrections** tab.
2. When it is your turn, read an open correction prompt and compare its three options with the story evidence.
3. Optionally open an option's **Hint**. To record hint use for the selected correction, enable **Use hint for selected correction** before choosing the option.
4. Select the option you believe is correct.
5. If you own an affected node and a correction is waiting for you, select **Approve**. Owners can approve a pending correction even when it is not their turn.
6. Once every required owner approves, the correction is applied and the turn advances.

A correct correction is worth 10 points. A recorded hint normally subtracts 3 points from that correction. An incorrect option earns 0 points. Resolved correction choices cannot be selected again.

### Teacher

Guide students toward the evidence, monitor pending owner approvals, and move to **Final Results** when correction work is complete.

## Phase 6: Final Results

The game scores the corrected graph and displays the completed activity.

### Everyone

1. Open **Results** and review:
   - the Phase 3 shared-graph F1 score;
   - the final corrected-graph F1 score;
   - correction points and hint penalties;
   - the overall team score;
   - participation totals and earned badges.
2. Compare the final graph with the earlier proposals and discuss what changed.
3. Review which evidence or group decisions led to the strongest connections.

### Teacher

Lead the closing discussion, then select **End Game**. The session moves to **Completed Games**, where its results can be opened again later.

## How graph scoring works

A connection is correct only when its source node, target node, and relationship label all match the solution. Arrow direction matters.

- **Precision** asks: Of the connections the group made, how many were correct?
- **Recall** asks: Of all correct solution connections, how many did the group find?
- **F1** balances precision and recall in one score.

The final team score combines the shared graph's Phase 3 F1, the corrected graph's final F1, and correction points. Participation records proposals, collaborative moves, chat messages, corrections, approvals, and hint use.

## Useful reminders

- The current phase and phase help are available at the top of the game workspace.
- Chat is unavailable only during **Initial Proposals**; it is available in the other phases.
- Use the workspace tabs to move between the source, proposals, comparisons, shared graph, results, and corrections when those views are available.
- Do not refresh or resubmit repeatedly while an action says it is being saved or submitted. If an error appears, check the current board or history before trying again.
