// Factories preserve separate puzzle and multiplayer state ownership.
// Callers control initialization timing; this module has no startup side effects.

export function createPuzzleState() {
  return {
    score: 0,
    story: "",
    combined: null,
    events: null,
    images: null,
    imageFiles: new Map(),
    game: null,
    missingArgumentIds: new Set(),
    activeDrag: null,
    activeConnector: null,
    activeImageDrag: null,
    activeEventDrag: null,
    activeBoardPan: null,
    applyingProgress: false,
    puzzleRenderOptions: {
      solutionMode: false,
      interactionEnabled: true,
    },
    puzzlePanels: {
      eventsCollapsed: false,
      argumentsCollapsed: false,
    },
    boardZoom: 1,
    boardSide: 0,
    timerStartedAt: null,
    timerIntervalId: null,
    elapsedSeconds: 0,
  };
}

export function createMultiplayerState(safeStorageGet) {
  return {
    token: safeStorageGet("mpToken"),
    apiBase: safeStorageGet("mpApiBase"),
    apiInfo: null,
    apiReady: false,
    user: null,
    games: [],
    game: null,
    localMode: false,
    selectedGameId: safeStorageGet("mpGameId"),
    selectedProposalId: "",
    comparisonLeftId: "",
    comparisonRightId: "",
    comparisonGraphZoom: 1,
    activeComparisonLens: "graph",
    comparisonScenarioNodeId: "",
    comparisonOverlayOpen: false,
    comparisonHost: "graph",
    highlightGuideOpen: false,
    collaborativeMovePending: false,
    pendingCollaborativeMove: null,
    collaborativePuzzleRenderBaseline: null,
    renderedPuzzleKey: "",
    puzzleSaveTimer: null,
    pendingPuzzleProgress: null,
    submissionReviewZooms: {},
    sharedGraphZoom: 1,
    chatCollapsed: false,
    lastDiscussionFocusEventId: "",
    pollId: null,
    games: [],
    completedGames: []
  };
}
