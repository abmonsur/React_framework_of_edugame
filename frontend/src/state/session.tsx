import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PropsWithChildren } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiClient, ApiError, createApiServices } from "../services/api";
import { createRealtimeSession, type RealtimeStatus } from "../services/realtime";
import type { ApiResult, AuthResult, Credentials, GameSummary, GameView, PublicUser, Registration, RequestOptions, PuzzleProgress } from "../types/contracts";
import type { PuzzleSubmissionHandle } from "../puzzle/types";
import type { Proposal } from "../submissions/types";
import { workspaceTabs, defaultTab } from "./workspace";
interface SessionSnapshot {
    token: string;
    user: PublicUser | null;
    gameId: string;
    game: GameView | null;
    games: GameSummary[];
    ready: boolean;
    restored: boolean;
    pending: number;
    error: string;
    realtime: RealtimeStatus;
    activeTab: string;
    tabs: string[];
    gamesLoading: boolean;
    gameLoading: boolean;
    statusMessage: string;
    statusError: boolean;
    toastMessage: string;
    toastSequence: number;
}
function saved(key: string) { try {
    return sessionStorage.getItem(key) || "";
}
catch {
    return "";
} }
function save(key: string, value: string) { try {
    value ? sessionStorage.setItem(key, value) : sessionStorage.removeItem(key);
}
catch { /* Optional storage. */ } }
class SessionStore {
    private snapshot: SessionSnapshot = { token: saved("mpToken"), user: null, gameId: "", game: null, games: [], ready: true, restored: false, pending: 0, error: "", realtime: "offline", activeTab: "", tabs: [], gamesLoading: false, gameLoading: false, statusMessage: "", statusError: false, toastMessage: "", toastSequence: 0 };
    private listeners = new Set<() => void>();
    private restorePromise?: Promise<void>;
    private listPromise?: Promise<void>;
    private generation = 0;
    private gameReadEpochs = new Map<string, number>();
    private controller: AbortController | null = null;
    private readSequence = 0;
    private etags = new Map<string, string>();
    private puzzle: PuzzleSubmissionHandle | null = null;
    private proposalBusy = false;
    private scores = new Map<string, Promise<void>>();
    navigate = (_path: string) => { };
    readonly client = new ApiClient({ token: () => this.snapshot.token, expired: () => this.clearSession("Your session expired. Please log in again."), pending: delta => this.update({ pending: Math.max(0, this.snapshot.pending + delta) }), error: error => this.update({ error }) });
    readonly api = createApiServices(this.client);
    getSnapshot = () => this.snapshot;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    update(patch: Partial<SessionSnapshot>) { this.snapshot = { ...this.snapshot, ...patch }; this.listeners.forEach(listener => listener()); }
    feedback = (kind: "status" | "toast", message: string, isError = false) => this.update(kind === "status" ? { statusMessage: message || "", statusError: isError } : { toastMessage: message || "", toastSequence: this.snapshot.toastSequence + 1 });
    gameReadEpoch = (id: string) => this.gameReadEpochs.get(id) || 0;
    invalidateGameReads = (id: string) => { this.gameReadEpochs.set(id, this.gameReadEpoch(id) + 1); };
    request = async <T,>(path: string, options?: RequestOptions): Promise<ApiResult<T>> => { const generation = this.generation; const result = await this.client.request<T>(path, options); if (generation !== this.generation)
        throw new DOMException("Session changed.", "AbortError"); return result; };
    async restore() { return this.restorePromise ||= (async () => { const generation = this.generation, token = this.snapshot.token; try {
        if (token) {
            const { user } = await this.api.auth.me();
            if (generation === this.generation && token === this.snapshot.token)
                this.update({ user });
        }
    }
    catch (error) {
        if (generation === this.generation && !(error instanceof ApiError && error.status === 401) && !(error instanceof DOMException && error.name === "AbortError"))
            this.clearSession(error instanceof Error ? error.message : "Session restoration failed.");
    }
    finally {
        this.update({ restored: true });
    } })(); }
    private accept(result: AuthResult) { this.client.abortReads(); this.controller?.abort(); this.generation++; this.listPromise = undefined; this.etags.clear(); save("mpToken", result.token); save("mpGameId", ""); this.update({ ...result, game: null, gameId: "", games: [], error: "", statusMessage: "", statusError: false, toastMessage: "", activeTab: "", tabs: [] }); this.navigate("/"); }
    clearSession(message = "") { this.generation++; this.listPromise = undefined; this.client.abortReads(); this.controller?.abort(); this.controller = null; this.readSequence++; this.etags.clear(); this.puzzle = null; save("mpToken", ""); save("mpGameId", ""); this.update({ token: "", user: null, game: null, gameId: "", games: [], activeTab: "", tabs: [], error: message, statusMessage: "", statusError: false, toastMessage: "", gameLoading: false, gamesLoading: false }); this.navigate("/"); }
    async login(credentials: Credentials) {
        try {
            this.accept(await this.api.auth.login(credentials));
        }
        catch (error) {
            // Preserve the existing, explicit local-account migration fallback.
            if (!(error instanceof ApiError && error.status === 401))
                throw error;
            let local: Registration | undefined;
            try {
                const users = JSON.parse(localStorage.getItem("mpLocalStoreV1") || "null")?.users || [];
                local = users.find((u: Registration) => u.username.toLowerCase().trim() === credentials.username.toLowerCase().trim() && u.password === credentials.password && ["teacher", "student"].includes(u.role));
            }
            catch { /* Invalid old local storage is not an authentication source. */ }
            if (!local)
                throw error;
            this.accept(await this.api.auth.register({ ...credentials, role: local.role }));
        }
    }
    async register(input: Registration) {
        try {
            this.accept(await this.api.auth.register(input));
        }
        catch (error) {
            if (!(error instanceof ApiError && error.status === 409))
                throw error;
            this.accept(await this.api.auth.login({ username: input.username, password: input.password }));
        }
    }
    async logout() { try {
        await this.api.auth.logout();
    }
    finally {
        this.clearSession();
    } }
    async loadGames() {
        if (!this.snapshot.user)
            return;
        if (this.listPromise)
            return this.listPromise;
        const generation = this.generation;
        this.update({ gamesLoading: true });
        this.listPromise = this.api.games.list().then(({ games }) => {
            if (generation === this.generation)
                this.update({ games });
        }).finally(() => {
            if (generation === this.generation) {
                this.listPromise = undefined;
                this.update({ gamesLoading: false });
            }
        });
        return this.listPromise;
    }
    private allowed(id: string) { const match = window.location.pathname.match(/^\/games\/([^/]+)\/?$/); return !match || decodeURIComponent(match[1]) === id; }
    async loadGame(id = this.snapshot.gameId, conditional = true) {
        if (!id || !this.snapshot.user || !this.allowed(id))
            return;
        this.controller?.abort();
        const controller = new AbortController();
        this.controller = controller;
        const sequence = ++this.readSequence, generation = this.generation, epoch = this.gameReadEpoch(id);
        const same = this.snapshot.game?.id === id;
        try {
            const result = await this.request<{
                game: GameView;
            }>(`/api/games/${encodeURIComponent(id)}`, { signal: controller.signal, ifNoneMatch: conditional && same ? this.etags.get(id) : undefined });
            if (sequence !== this.readSequence || generation !== this.generation || controller !== this.controller || epoch !== this.gameReadEpoch(id) || !this.allowed(id) || result.notModified)
                return;
            const game = result.data.game, previous = this.snapshot.game;
            if (previous?.id === game.id && game.constructionRevision < previous.constructionRevision)
                return;
            this.etags.set(id, result.etag);
            const tabs = workspaceTabs(game.phase, this.snapshot.user!.role);
            const activeTab = previous?.id !== game.id || previous.phase !== game.phase || !tabs.includes(this.snapshot.activeTab) ? defaultTab(game.phase, tabs) : this.snapshot.activeTab;
            save("mpGameId", game.id);
            this.update({ game, gameId: game.id, tabs, activeTab });
        }
        catch (error) {
            if (error instanceof ApiError && [403, 404].includes(error.status) && sequence === this.readSequence) {
                this.update({ game: null, gameId: "", activeTab: "", tabs: [] });
                save("mpGameId", "");
                if (window.location.pathname === `/games/${encodeURIComponent(id)}`)
                    this.navigate("/games");
            }
            if (!(error instanceof DOMException && error.name === "AbortError"))
                throw error;
        }
        finally {
            if (this.controller === controller)
                this.controller = null;
        }
    }
    async route(path: string) { if (!this.snapshot.restored || !this.snapshot.user)
        return; const match = path.match(/^\/games\/([^/]+)\/?$/); if (!match)
        return; const id = decodeURIComponent(match[1]); if (this.snapshot.gameId === id)
        return; this.update({ gameLoading: true }); try {
        await this.loadGame(id, false);
    }
    finally {
        if (path === window.location.pathname)
            this.update({ gameLoading: false });
    } }
    async refresh() { await Promise.all([this.loadGames(), this.loadGame(this.snapshot.gameId, false)]); }
    selectTab(tab: string) { if (this.snapshot.tabs.includes(tab))
        this.update({ activeTab: tab }); }
    registerPuzzle = (puzzle: PuzzleSubmissionHandle) => { this.puzzle = puzzle; return () => { if (this.puzzle === puzzle)
        this.puzzle = null; }; };
    async scoreProposal(id: string, name: string) { const s = this.snapshot; if (!s.game || s.user?.role !== "teacher")
        throw new Error("Teacher access required."); const key = `${s.token}:${s.game.id}:${id}`; if (this.scores.has(key))
        return this.scores.get(key); const operation = (async () => { this.invalidateGameReads(s.game!.id); try {
        await this.request(`/api/games/${encodeURIComponent(s.game!.id)}/proposals/${encodeURIComponent(id)}/score`, { method: "POST", body: {} });
    }
    finally {
        this.invalidateGameReads(s.game!.id);
        if (this.snapshot.token === s.token && this.snapshot.gameId === s.game!.id)
            await this.refresh();
    } if (this.snapshot.token === s.token && this.snapshot.gameId === s.game!.id)
        this.feedback("status", `Scored ${name}'s submission.`); })(); this.scores.set(key, operation); try {
        await operation;
    }
    finally {
        this.scores.delete(key);
    } }
    async selectProposal(id: string, name: string) { const s = this.snapshot; if (s.user?.role !== "teacher")
        return; const proposal = (s.game?.proposals as Proposal[] | undefined)?.find(p => p.id === id); if (proposal && !proposal.score)
        await this.scoreProposal(id, name); }
    async submitPuzzle() {
        if (this.proposalBusy)
            return;
        const s = this.snapshot, puzzle = this.puzzle;
        if (s.user?.role !== "student" || s.game?.phase !== "initial_proposals" || !puzzle)
            throw new Error("Only students can submit their board during Initial Proposals.");
        let proposal = puzzle.proposal();
        if (!proposal.filledCount)
            throw new Error("Place at least one puzzle piece on the board before submitting.");
        this.proposalBusy = true;
        this.invalidateGameReads(s.game.id);
        try {
            const progress = await puzzle.flush();
            proposal = puzzle.proposal(progress);
            if (this.snapshot.token !== s.token || this.snapshot.gameId !== s.game.id)
                throw new DOMException("Game changed.", "AbortError");
            const known = new Set(s.game.nodes.map(node => node.id));
            const changes = proposal.changes.filter(change => known.has(change.edge.source) && known.has(change.edge.target));
            const offGraphPlacements = proposal.changes.filter(change => !known.has(change.edge.source) || !known.has(change.edge.target)).map(change => change.edge);
            await this.request(`/api/games/${encodeURIComponent(s.game.id)}/proposals`, { method: "POST", body: { change: { action: "batch", changes }, rationale: "", metadata: { type: "puzzle-board", ...(s.game.puzzleData?.argumentModelVersion === 2 ? { argumentModelVersion: 2 } : {}), boardEdges: proposal.boardEdges, puzzle: proposal.puzzle, puzzleProgress: progress, skipped: proposal.skipped, offGraphPlacements, filledCount: proposal.filledCount, placedCount: proposal.placedCount, totalSlots: proposal.totalSlots } } });
        }
        finally {
            this.invalidateGameReads(s.game.id);
            this.proposalBusy = false;
            if (this.snapshot.token === s.token && this.snapshot.gameId === s.game.id)
                await this.refresh();
        }
    }
    dispose() { this.controller?.abort(); this.client.abortReads(); }
}
const SessionContext = createContext<SessionStore | null>(null);
export function SessionProvider({ children }: PropsWithChildren) {
    const [store] = useState(() => new SessionStore());
    const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
    const navigate = useNavigate(), location = useLocation();
    useLayoutEffect(() => { store.navigate = path => { if (window.location.pathname !== path)
        navigate(path); }; return () => store.dispose(); }, [store, navigate]);
    useEffect(() => { void store.restore(); }, [store]);
    useEffect(() => { if (snapshot.restored && snapshot.user && location.pathname === window.location.pathname)
        void store.route(location.pathname).catch(error => { if (error.name !== "AbortError")
            store.update({ error: error.message }); }); }, [location.pathname, snapshot.restored, snapshot.user?.id, store]);
    useEffect(() => { if (snapshot.user)
        void store.loadGames().catch(() => { }); }, [snapshot.user?.id, store]);
    const connection = useRef<ReturnType<typeof createRealtimeSession> | null>(null);
    useEffect(() => { if (!snapshot.token || !snapshot.user) {
        store.update({ realtime: "offline" });
        return;
    } const session = createRealtimeSession(snapshot.token, { changed: id => { void store.loadGame(id, false).catch(error => store.feedback("status", error.message, true)); }, status: (realtime, error) => store.update({ realtime, ...(error ? { error } : {}) }) }); connection.current = session; session.selectGame(store.getSnapshot().gameId); return () => { session.dispose(); connection.current = null; }; }, [snapshot.token, snapshot.user?.id, store]);
    useEffect(() => { connection.current?.selectGame(snapshot.gameId); }, [snapshot.gameId]);
    useEffect(() => { if (!snapshot.user || !snapshot.gameId)
        return; let busy = false; const timer = setInterval(() => { if (busy)
        return; busy = true; void store.loadGame().catch(error => store.feedback("status", error.message, true)).finally(() => { busy = false; }); }, 3000); return () => clearInterval(timer); }, [snapshot.user?.id, snapshot.gameId, store]);
    return <SessionContext.Provider value={store}>{children}</SessionContext.Provider>;
}
export function useSession() { const store = useContext(SessionContext); if (!store)
    throw new Error("useSession requires SessionProvider."); const state = useSyncExternalStore(store.subscribe, store.getSnapshot); return useMemo(() => ({ ...state, api: store.api, request: store.request, feedback: store.feedback, gameReadEpoch: store.gameReadEpoch, invalidateGameReads: store.invalidateGameReads, registerPuzzle: store.registerPuzzle, login: (input: Credentials) => store.login(input), register: (input: Registration) => store.register(input), logout: () => store.logout(), loadGames: () => store.loadGames(), refresh: () => store.refresh(), selectTab: (tab: string) => store.selectTab(tab), submitPuzzle: () => store.submitPuzzle(), scoreProposal: (id: string, name: string) => store.scoreProposal(id, name), selectProposal: (id: string, name: string) => store.selectProposal(id, name), clearError: () => store.update({ error: "" }) }), [state, store]); }
export function useAuth() { const { user, token, ready, login, register, logout } = useSession(); return { user, token, ready, login, register, logout }; }
