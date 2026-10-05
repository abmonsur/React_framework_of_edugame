// Static references are collected only when the entries call these factories.

export function collectPuzzleElements(root = document) {
  return {
    zipInput: root.querySelector("#zipInput"),
    buildButton: root.querySelector("#buildButton"),
    demoButton: root.querySelector("#demoButton"),
    loadStatus: root.querySelector("#loadStatus"),
    score: root.querySelector("#score"),
    timerClock: root.querySelector("#timerClock"),
    storyTitle: root.querySelector("#storyTitle"),
    storyText: root.querySelector("#storyText"),
    storyboard: root.querySelector("#storyboard"),
    toggleStoryboardButton: root.querySelector("#toggleStoryboardButton"),
    toggleSetupButton: root.querySelector("#toggleSetupButton"),
    toggleOptionsButton: root.querySelector("#toggleOptionsButton"),
    hideSetupPanelButton: root.querySelector("#hideSetupPanelButton"),
    hideOptionsPanelButton: root.querySelector("#hideOptionsPanelButton"),
    setupPanel: root.querySelector("#setupPanel"),
    optionsPanel: root.querySelector("#optionsPanel"),
    optionsList: root.querySelector("#optionsList"),
    puzzleLayout: root.querySelector("#puzzleLayout"),
    puzzleEventPanel: root.querySelector("#puzzleEventPanel"),
    puzzleArgumentPanel: root.querySelector("#puzzleArgumentPanel"),
    puzzleBoardViewport: root.querySelector("#puzzleBoardViewport"),
    puzzleBoardStage: root.querySelector("#puzzleBoardStage"),
    puzzleBoard: root.querySelector("#puzzleBoard"),
    puzzleEventColumn: root.querySelector("#puzzleEventColumn"),
    puzzleArgumentColumn: root.querySelector("#puzzleArgumentColumn"),
    togglePuzzleEventsButton: root.querySelector("#togglePuzzleEventsButton"),
    togglePuzzleArgumentsButton: root.querySelector("#togglePuzzleArgumentsButton"),
    puzzleZoomSlider: root.querySelector("#puzzleZoomSlider"),
    puzzleZoomValue: root.querySelector("#puzzleZoomValue"),
    zoomOutButton: root.querySelector("#zoomOutButton"),
    zoomInButton: root.querySelector("#zoomInButton"),
    resetZoomButton: root.querySelector("#resetZoomButton"),
    reviewTimeline: root.querySelector("#reviewTimeline"),
    puzzleModeTitle: root.querySelector("#puzzleModeTitle"),
    puzzleBoardTitle: root.querySelector("#puzzleBoardTitle"),
    checkPuzzleButton: root.querySelector("#checkPuzzleButton"),
    newPuzzleButton: root.querySelector("#newPuzzleButton"),
    template: root.querySelector("#argumentPieceTemplate"),
  };
}

export function collectMultiplayerElements(root = document) {
  return {
    authView: root.querySelector("#mpAuthView"),
    sessionView: root.querySelector("#mpSessionView"),
    status: root.querySelector("#mpStatus"),
    userBadge: root.querySelector("#mpUserBadge"),
    buildBadge: root.querySelector("#mpBuildBadge"),
    // showPuzzleButton: root.querySelector("#mpShowPuzzleButton"),
    solutionBoardAction: root.querySelector("#mpSolutionBoardAction"),
    solutionBoardButton:root.querySelector("#mpSolutionBoardButton"),
    proposalInstructions: root.querySelector("#mpProposalInstructions"),
    proposalInfoButton: root.querySelector("#mpProposalInfoButton"),
    proposalInfoCard: root.querySelector("#mpProposalInfoCard"),
    proposalInfoGotIt: root.querySelector("#mpProposalInfoGotIt"),
    submitPuzzleButton: root.querySelector("#mpSubmitPuzzleButton"),
    submitPuzzleHeaderButton: root.querySelector("#mpSubmitPuzzleHeaderButton"),
    logoutButton: root.querySelector("#mpLogoutButton"),
    refreshButton: root.querySelector("#mpRefreshButton"),
    loginForm: root.querySelector("#mpLoginForm"),
    registerForm: root.querySelector("#mpRegisterForm"),
    loginDialog: root.querySelector("#mpLoginDialog"),
    registerDialog: root.querySelector("#mpRegisterDialog"),
    showLoginButton: root.querySelector("#mpShowLoginButton"),
    showRegisterButton: root.querySelector("#mpShowRegisterButton"),
    loginCancelButton: root.querySelector("#mpLoginCancelButton"),
    registerCancelButton: root.querySelector("#mpRegisterCancelButton"),
    loginDialogStatus: root.querySelector("#mpLoginDialogStatus"),
    registerDialogStatus: root.querySelector("#mpRegisterDialogStatus"),
    createGameForm: root.querySelector("#mpCreateGameForm"),
    joinGameForm: root.querySelector("#mpJoinGameForm"),
    backToMenuButton: root.querySelector("#mpBackToMenuButton"),
    gameList: root.querySelector("#mpGameList"),
    gameListTitle: root.querySelector("#mpGameListTitle"),
    workspace: root.querySelector("#mpGameWorkspace"),
    gameTitle: root.querySelector("#mpGameTitle"),
    headerPlayersWrapper: root.querySelector("#mpHeaderPlayersWrapper"),
    headerPlayersButton: root.querySelector("#mpHeaderPlayersButton"),
    headerPlayerCount: root.querySelector("#mpHeaderPlayerCount"),
    headerPlayersCard: root.querySelector("#mpHeaderPlayersCard"),
    headerPlayersList: root.querySelector("#mpHeaderPlayersList"),
    headerPlayerAvatars: root.querySelector("#mpHeaderPlayerAvatars"),
    headerPlayersSubtitle: root.querySelector("#mpHeaderPlayersSubtitle"),
    joinCode: root.querySelector("#mpJoinCode"),
    phaseProgress: root.querySelector("#mpPhaseProgress"),
    phaseControlRow: root.querySelector("#mpPhaseControlRow"),
    nextPhaseButton: root.querySelector("#mpNextPhaseButton"),
    prevPhaseButton: root.querySelector("#mpPrevPhaseButton"),
    endGameButton: root.querySelector("#mpEndGameButton"),
    playerList: root.querySelector("#mpPlayerList"),
    assignedTexts: root.querySelector("#mpAssignedTexts"),
    assignedNodes: root.querySelector("#mpAssignedNodes"),
    turnSummary: root.querySelector("#mpTurnSummary"),
    sharedGraphPanel: root.querySelector("#mpSharedGraphPanel"),
    nodeDetail: root.querySelector("#mpNodeDetail"),
    proposalsPanel: root.querySelector("#mpProposalsPanel"),
    proposalsTitle: root.querySelector("#mpProposalsTitle"),
    proposalComparisonToggleButton: root.querySelector("#mpProposalComparisonToggleButton"),
    proposalComparisonPanel: root.querySelector("#mpProposalComparisonPanel"),
    belowBoard: root.querySelector("#mpBelowBoard"),
    sharedPuzzleLayout: root.querySelector("#mpSharedPuzzleLayout"),
    sharedPuzzleEventPanel: root.querySelector("#mpSharedPuzzleEventPanel"),
    sharedPuzzleEventColumn: root.querySelector("#mpSharedPuzzleEventColumn"),
    sharedPuzzleArgumentPanel: root.querySelector("#mpSharedPuzzleArgumentPanel"),
    sharedPuzzleArgumentColumn: root.querySelector("#mpSharedPuzzleArgumentColumn"),
    toggleSharedPuzzleEventsButton: root.querySelector("#mpToggleSharedPuzzleEventsButton"),
    toggleSharedPuzzleArgumentsButton: root.querySelector("#mpToggleSharedPuzzleArgumentsButton"),
    sharedPuzzleBoardStage: root.querySelector("#mpSharedPuzzleBoardStage"),
    sharedPuzzleBoard: root.querySelector("#mpSharedPuzzleBoard"),
    graph: root.querySelector("#mpGraph"),
    sharedGraphZoomControls: root.querySelector("#mpSharedGraphZoomControls"),
    sharedGraphZoomOutButton: root.querySelector("#mpSharedGraphZoomOutButton"),
    sharedGraphZoomInButton: root.querySelector("#mpSharedGraphZoomInButton"),
    sharedGraphResetZoomButton: root.querySelector("#mpSharedGraphResetZoomButton"),
    sharedGraphZoomSlider: root.querySelector("#mpSharedGraphZoomSlider"),
    sharedGraphZoomValue: root.querySelector("#mpSharedGraphZoomValue"),
    resetConstructionButton: root.querySelector("#mpResetConstructionButton"),
    submitCollaborativeMoveButton: root.querySelector("#mpSubmitCollaborativeMoveButton"),
    comparisonToggleButton: root.querySelector("#mpComparisonToggleButton"),
    highlightGuideButton: root.querySelector("#mpHighlightGuideButton"),
    highlightGuidePanel: root.querySelector("#mpHighlightGuidePanel"),
    highlightGuideCloseButton: root.querySelector("#mpHighlightGuideCloseButton"),
    puzzleProposalTools: root.querySelector("#mpPuzzleProposalTools"),
    submitPuzzleProposalButton: root.querySelector("#mpSubmitPuzzleProposalButton"),
    proposalForm: root.querySelector("#mpProposalForm"),
    comparisonPanel: root.querySelector("#mpComparisonPanel"),
    proposalList: root.querySelector("#mpProposalList"),
    proposalReview: root.querySelector("#mpProposalReview"),
    scoringPanel: root.querySelector("#mpScoringPanel"),
    scoringSummary: root.querySelector("#mpScoringSummary"),
    issueList: root.querySelector("#mpIssueList"),
    finalResults: root.querySelector("#mpFinalResults"),
    correctionsPanel: root.querySelector("#mpCorrectionsPanel"),
    correctionList: root.querySelector("#mpCorrectionList"),
    hintToggle: root.querySelector("#mpHintToggle"),
    chatPanel: root.querySelector("#mpChatPanel"),
    chatToggleButton: root.querySelector("#mpChatToggleButton"),
    chatBody: root.querySelector("#mpChatBody"),
    chatLog: root.querySelector("#mpChatLog"),
    chatForm: root.querySelector("#mpChatForm"),
    boardBanner: root.querySelector("#boardBanner"),
    boardBannerTitle: root.querySelector("#boardBannerTitle"),
    boardBannerHint: root.querySelector("#boardBannerHint"),
    puzzleSubmitStatus: root.querySelector("#puzzleSubmitStatus"),
    toast: root.querySelector("#mpToast"),
    toastMessage: root.querySelector("#mpToastMessage"),
    toastClose: root.querySelector("#mpToastClose"),
    homeView: root.querySelector("#mpHomeView"),
    myGamesView: root.querySelector("#mpMyGamesView"),
    homeNavButton: root.querySelector("#mpHomeNavButton"),
    myGamesNavButton: root.querySelector("#mpMyGamesNavButton"),
    pastGamesList: root.querySelector("#mpPastGamesList")
  };
}

export function resolvePuzzleTarget(target, root = document) {
  if (typeof target === "string") return root.querySelector(target);
  return target || null;
}

export function createPuzzleTargets(els, root = document) {
  const defaultPuzzleTargets = {
    puzzleLayout: els.puzzleLayout,
    puzzleEventPanel: els.puzzleEventPanel,
    puzzleArgumentPanel: els.puzzleArgumentPanel,
    puzzleBoardViewport: els.puzzleBoardViewport,
    puzzleBoardStage: els.puzzleBoardStage,
    puzzleBoard: els.puzzleBoard,
    puzzleEventColumn: els.puzzleEventColumn,
    puzzleArgumentColumn: els.puzzleArgumentColumn,
    togglePuzzleEventsButton: els.togglePuzzleEventsButton,
    togglePuzzleArgumentsButton: els.togglePuzzleArgumentsButton,
    puzzleZoomSlider: els.puzzleZoomSlider,
    puzzleZoomValue: els.puzzleZoomValue,
    zoomOutButton: els.zoomOutButton,
    zoomInButton: els.zoomInButton,
    resetZoomButton: els.resetZoomButton,
    puzzleBoardTitle: els.puzzleBoardTitle,
  };

  function setPuzzleRenderTargets(targets = {}) {
    const source = targets || {};
    Object.entries(defaultPuzzleTargets).forEach(([key, defaultTarget]) => {
      const target = Object.prototype.hasOwnProperty.call(source, key)
        ? resolvePuzzleTarget(source[key], root)
        : defaultTarget;
      els[key] = target || defaultTarget;
    });
  }

  return { defaultPuzzleTargets, setPuzzleRenderTargets };
}

export function cssEscape(value) {
  if (window.CSS?.escape) return CSS.escape(value);
  return String(value).replace(/["\\]/g, "\\$&");
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function escapePuzzleHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

export function escapeMultiplayerHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

export function formData(form) {
    return Object.fromEntries(new FormData(form).entries());
  }
