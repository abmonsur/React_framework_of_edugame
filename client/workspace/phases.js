export const PHASE_LABELS = {
    setup: "Setup",
    initial_proposals: "Initial Proposals",
    collaborative_construction: "Collaborative Construction",
    scoring_discussion: "Scoring and Discussion",
    corrections: "Corrections",
    final_results: "Final Results",
  };
export const PHASE_ORDER = Object.keys(PHASE_LABELS);
export function phaseLabel(phase) {
    return PHASE_LABELS[phase] || phase || "Unknown";
  }

export function createPhaseControls({ state, els, roleIsTeacher, api, renderGame, setStatus, escapeHtml }) {
  let lastPhaseHelpPhase = null;
  const PHASE_HELP = {
    setup: {
      title: "Setup",
      description: "Prepare for the activity and review the source material.",
      teacher: "Review the game setup, make sure players are ready, then begin Initial Proposals.",
      student: "Review the source material and assignments. Wait for the teacher to begin Initial Proposals."
    },

    initial_proposals: {
      title: "Initial Proposals",
      description: "Each player creates their own interpretation of the story.",
      teacher: "Monitor student submissions. When everyone has submitted their proposal, move the group to Collaborative Construction.",
      student: "Build your own story graph by connecting story elements to events, then submit your proposal."
    },

    collaborative_construction: {
      title: "Collaborative Construction",
      description: "Compare ideas and work together to create a shared story graph.",
      teacher: "Guide the group as students compare proposals and construct their shared graph.",
      student: "Compare proposals, discuss different connections, and work with your group to build the shared story graph."
    },

    scoring_discussion: {
      title: "Scoring & Discussion",
      description: "Review the shared graph and discuss the group's reasoning.",
      teacher: "Review the group's result and guide discussion around the connections and scoring.",
      student: "Review the shared graph, discuss the group's choices, and explain the reasoning behind the connections."
    },

    corrections: {
      title: "Corrections",
      description: "Review the results and improve the story graph.",
      teacher: "Guide students as they review their results and make final corrections.",
      student: "Use the feedback and discussion to identify mistakes and correct the shared story graph."
    },

    final_results: {
      title: "Final Results",
      description: "Review the completed activity and final results.",
      teacher: "Review the final graph and results with the group and discuss what they learned.",
      student: "Review the final graph, your group's results, and how the completed story compares with your earlier ideas."
    }
  };

  function renderPhaseProgress() {
    if (!els.phaseProgress) return;
    els.phaseProgress.innerHTML = "";
    if (!state.game?.phase) return;
    const phase = document.createElement("span");
    phase.className = "mp-current-phase-badge";
    phase.textContent = phaseLabel(state.game.phase);
    els.phaseProgress.append(phase);
  }

  // function renderMissionGuide() {
  //   const guide = document.querySelector("#mpMissionGuide");
  //   if (!guide) return;
  //   const phase = state.game?.phase;
  //   const role = roleIsTeacher() ? "teacher" : "student";
  //   const mission = PHASE_MISSIONS[phase]?.[role];
  //   // Only phases with configured missions display the guide.
  //   if (!state.game || !mission) {
  //     guide.hidden = true;
  //     return;
  //   }
  //   guide.hidden = false;
  //   document.querySelector("#mpMissionEyebrow").textContent =mission.eyebrow;
  //   document.querySelector("#mpMissionTitle").textContent =mission.title;
  //   document.querySelector("#mpMissionDescription").textContent =mission.description;
  //   document.querySelector("#mpMissionNextText").textContent = mission.next;
  //   const stepsContainer = document.querySelector("#mpMissionSteps");
  //   stepsContainer.replaceChildren();
  //   mission.steps.forEach((step, index) => {
  //     const item = document.createElement("article");
  //     item.className = "mp-mission-step";
  //     const icon = document.createElement("span");
  //     icon.className = "mp-mission-step-icon";
  //     icon.setAttribute("aria-hidden", "true");
  //     icon.textContent = step.icon;
  //     const content = document.createElement("div");

  //     const title = document.createElement("strong");
  //     title.textContent = `${index + 1}. ${step.title}`;
  //     const description = document.createElement("p");
  //     description.textContent = step.description;
  //     content.append(title, description);
  //     item.append(icon, content);
  //     stepsContainer.append(item);
  //   });
  // }
  function renderPhaseDropdown() {
    const dropdown =
      document.querySelector("#mpPhaseDropdown");

    if (!dropdown || !state.game) {
      return;
    }

    const currentPhaseIndex =
      PHASE_ORDER.indexOf(state.game.phase);

    dropdown.innerHTML = PHASE_ORDER
      .map((phase, index) => {

        const isCurrent =
          phase === state.game.phase;

        const isCompleted =
          index < currentPhaseIndex;

        const statusClass =
          isCurrent
            ? "current"
            : isCompleted
              ? "completed"
              : "upcoming";

        const statusIcon =
          isCompleted
            ? "✓"
            : isCurrent
              ? "●"
              : "○";

        return `
          <div
            class="mp-phase-dropdown-item ${statusClass}">

            <span class="mp-phase-dropdown-status">
              ${statusIcon}
            </span>

            <div class="mp-phase-dropdown-item-content">
              <span class="mp-phase-dropdown-number">
                Phase ${index + 1}
              </span>

              <strong>
                ${escapeHtml(phaseLabel(phase))}
              </strong>
            </div>

            ${
              isCurrent
                ? `<span class="mp-phase-current-label">Current</span>`
                : ""
            }

          </div>
        `;
      })
      .join("");
  }
  function renderPhaseHelp() {
  const help = PHASE_HELP[state.game?.phase];
  if (!help) return;

  const title = document.querySelector("#mpPhaseHelpTitle");
  const description = document.querySelector("#mpPhaseHelpDescription");
  const roleLabel = document.querySelector("#mpPhaseHelpRoleLabel");
  const roleText = document.querySelector("#mpPhaseHelpRoleText");

  if (title) title.textContent = help.title;
  if (description) description.textContent = help.description;

  if (roleIsTeacher()) {
    if (roleLabel) roleLabel.textContent = "Teacher guidance";
    if (roleText) roleText.textContent = help.teacher;
  } else {
    if (roleLabel) roleLabel.textContent = "Your task";
    if (roleText) roleText.textContent = help.student;
  }
}

function openPhaseHelp() {
  const popover = document.querySelector("#mpPhaseHelpPopover");
  const button = document.querySelector("#mpPhaseInfoButton");
  if (!popover || !button) return;

  renderPhaseHelp();
  popover.hidden = false;
  button.setAttribute("aria-expanded", "true");
}

function closePhaseHelp() {
  const popover = document.querySelector("#mpPhaseHelpPopover");
  const button = document.querySelector("#mpPhaseInfoButton");
  if (!popover || !button) return;

  popover.hidden = true;
  button.setAttribute("aria-expanded", "false");
}
  function maybeOpenPhaseHelpForPhase() {
    const phase = state.game?.phase;
    if (!phase || phase === lastPhaseHelpPhase) return;

    lastPhaseHelpPhase = phase;

    requestAnimationFrame(() => {
      openPhaseHelp();
      setTimeout(() => {
        closePhaseHelp();
      }, 5000);
    });
  }
  function bindPhaseHelpControls() {
    document.addEventListener("click", (event) => {
      /* ============================
        PHASE INFO
        ============================ */
        if (event.target.closest("#mpPhaseInfoButton")) {
          const popover = document.querySelector("#mpPhaseHelpPopover");
          if (!popover) return;

          if (popover.hidden) {
            openPhaseHelp();
          } else {
            closePhaseHelp();
          }
          return;
        }
      /* ============================
        CLOSE PHASE INFO
        ============================ */
      const phaseHelpPopover = document.querySelector("#mpPhaseHelpPopover");

      if (
        phaseHelpPopover &&
        !phaseHelpPopover.hidden &&
        !event.target.closest(".mp-phase-help-wrap")
      ) {
        phaseHelpPopover.hidden = true;
        document
          .querySelector("#mpPhaseInfoButton")
          ?.setAttribute("aria-expanded", "false");
      }
      /* ============================
        PHASE DROPDOWN
        ============================ */

      const phaseDropdownButton =
        event.target.closest("#mpPhaseDropdownButton");

      const phaseDropdown =
        document.querySelector("#mpPhaseDropdown");

      if (phaseDropdownButton && phaseDropdown) {
        const opening = phaseDropdown.hidden;

        phaseDropdown.hidden = !opening;

        phaseDropdownButton.setAttribute(
          "aria-expanded",
          String(opening)
        );

        return;
      }
      /* ============================
        CLOSE PHASE DROPDOWN
        WHEN CLICKING OUTSIDE
        ============================ */
      if (
        phaseDropdown &&
        !phaseDropdown.hidden &&
        !event.target.closest(".mp-game-header-phase")
      ) {
        phaseDropdown.hidden = true;

        document
          .querySelector("#mpPhaseDropdownButton")
          ?.setAttribute(
            "aria-expanded",
            "false"
          );
      }
    });
    const phaseHelpWrap = document.querySelector(".mp-phase-help-wrap");
    phaseHelpWrap?.addEventListener("mouseenter", () => {
      openPhaseHelp();
    });
    phaseHelpWrap?.addEventListener("mouseleave", () => {
      closePhaseHelp();
    });
  }

  function bindPhaseTransitions() {
    async function changePhase(targetPhase, button) {
      if (!targetPhase) return;
      button.disabled = true;
      button.classList.add("mp-btn-loading");
      try {
        const { game } = await api(`/api/games/${state.game.id}/phase`, {
          method: "POST",
          body: { phase: targetPhase },
        });
        state.game = game;
        renderGame();
        setStatus(`Phase set to ${phaseLabel(game.phase)}.`);
      } catch (error) {
        setStatus(error.message, true);
      } finally {
        button.disabled = false;
        button.classList.remove("mp-btn-loading");
      }
    }

    els.nextPhaseButton?.addEventListener("click", () => {
      changePhase(PHASE_ORDER[PHASE_ORDER.indexOf(state.game?.phase) + 1], els.nextPhaseButton);
    });

    els.prevPhaseButton?.addEventListener("click", () => {
      const index = PHASE_ORDER.indexOf(state.game?.phase);
      changePhase(index > 0 ? PHASE_ORDER[index - 1] : null, els.prevPhaseButton);
    });
  }

  function renderPhaseControls() {
    const phaseIndex = PHASE_ORDER.indexOf(state.game.phase);
    const nextPhase = PHASE_ORDER[phaseIndex + 1];
    const prevPhase = phaseIndex > 0 ? PHASE_ORDER[phaseIndex - 1] : null;
    if (els.phaseControlRow) els.phaseControlRow.hidden = !roleIsTeacher() || !(prevPhase || nextPhase);
    els.nextPhaseButton.hidden = !roleIsTeacher() || !nextPhase;
    if (nextPhase) {
      els.nextPhaseButton.textContent = `Next Phase →`;
    }
    els.prevPhaseButton.hidden = !roleIsTeacher() || !prevPhase;
    if (prevPhase) {
      els.prevPhaseButton.textContent =`← Prev Phase`;

      els.prevPhaseButton.title =`Go back to ${phaseLabel(prevPhase)}`;
    }
    if (els.endGameButton) {
      els.endGameButton.hidden = !(
          roleIsTeacher() &&
          state.game?.phase === "final_results"
        );
      }
  }

  return { renderPhaseProgress, renderPhaseDropdown, renderPhaseHelp, openPhaseHelp,
    closePhaseHelp, maybeOpenPhaseHelpForPhase, renderPhaseControls,
    bindPhaseHelpControls, bindPhaseTransitions };
}
