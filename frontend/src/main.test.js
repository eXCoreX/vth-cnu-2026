import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadRoster, renderRosterUI, isValidMatchResult, resolveHalUrl } from './main.js';

describe('HATEOAS UI Contract Tests (ua.cdu.edu.fotius.fspm.valorant)', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="auth-box"></div>
            <div id="user-select"></div>
            <div id="roster-header"></div>
            <div id="agents-grid"></div>
            <div id="hateoas-actions"></div>
        `;
    });

    it('GIVEN Roster response WITH _links.lock_in THEN renders Lock In button in DOM', () => {
        const mockRoster = {
            id: "r-101", mapName: "Ascent", status: "DRAFT", members: [],
            _links: { lock_in: { href: "/api/v1/rosters/r-101/lock", method: "POST" } }
        };
        renderRosterUI(mockRoster);
        const lockBtn = document.getElementById('lock-btn');
        expect(lockBtn).not.toBeNull();
        expect(lockBtn.textContent).toBe('LOCK IN ROSTER');
    });

    it("GIVEN null roster with reason 'unauthenticated' THEN shows Not Logged In prompt and pulses auth-box", () => {
        renderRosterUI(null, 'unauthenticated');
        const header = document.getElementById('roster-header');
        expect(header.textContent).toMatch(/Not Logged In/i);
        const gotoBtn = document.getElementById('goto-login-btn');
        expect(gotoBtn).not.toBeNull();
        expect(document.getElementById('auth-box').className).toMatch(/animate-pulse/);
    });

    it("GIVEN null roster with reason 'error' THEN clears any pulse and shows no login prompt", () => {
        renderRosterUI(null, 'error');
        const header = document.getElementById('roster-header');
        expect(header.innerHTML).toBe('');
        expect(document.getElementById('auth-box').className).not.toMatch(/animate-pulse/);
    });

    it('GIVEN authenticated roster THEN clears auth-box pulse left over from a prior prompt', () => {
        renderRosterUI(null, 'unauthenticated');
        expect(document.getElementById('auth-box').className).toMatch(/animate-pulse/);
        const mockRoster = {
            id: "r-101", mapName: "Ascent", status: "DRAFT", members: [],
            _links: {}
        };
        renderRosterUI(mockRoster);
        expect(document.getElementById('auth-box').className).not.toMatch(/animate-pulse/);
    });

    it('GIVEN ARCHIVED roster THEN renders UNARCHIVE ROSTER button', () => {
        const mockRoster = {
            id: "r-101", mapName: "Ascent", status: "ARCHIVED", members: [],
            _links: { unarchive: { href: "/api/v1/rosters/r-101/unarchive", method: "POST" } }
        };
        renderRosterUI(mockRoster);
        const unarchiveBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'UNARCHIVE ROSTER');
        expect(unarchiveBtn).not.toBeNull();
        expect(unarchiveBtn.className).toContain('bg-blue-600');
    });

    it('GIVEN DRAFT roster THEN does NOT render UNARCHIVE ROSTER button', () => {
        const mockRoster = {
            id: "r-101", mapName: "Ascent", status: "DRAFT", members: [],
            _links: {}
        };
        renderRosterUI(mockRoster);
        const unarchiveBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'UNARCHIVE ROSTER');
        expect(unarchiveBtn).toBeUndefined();
    });

    it('GIVEN empty DRAFT roster (members: []) THEN renders 5 EMPTY slot placeholders', () => {
        const mockRoster = {
            id: "r-101", mapName: "Ascent", status: "DRAFT", members: [],
            _links: { self: { href: "/api/v1/rosters/r-101", method: "GET" } }
        };
        renderRosterUI(mockRoster);
        const grid = document.getElementById('agents-grid');
        expect(grid.innerHTML).toContain('SLOT #1 EMPTY');
        expect(grid.innerHTML).toContain('SLOT #5 EMPTY');
    });

    it('GIVEN roster response with MISSING members field (malformed) THEN does not crash and renders empty slots', () => {
        const malformedRoster = {
            id: "r-101", mapName: "Ascent", status: "DRAFT",
            _links: { self: { href: "/api/v1/rosters/r-101", method: "GET" } }
        };
        expect(() => renderRosterUI(malformedRoster)).not.toThrow();
        expect(document.getElementById('agents-grid').innerHTML).toContain('SLOT #1 EMPTY');
    });
});

describe('Match submission result validation (no false success card)', () => {
    it('GIVEN a well-formed result THEN it is valid', () => {
        expect(isValidMatchResult({ matchId: 'm-1', deltaRR: 17, tierStatus: 'MAINTAINED' })).toBe(true);
    });

    it('GIVEN negative deltaRR THEN still valid', () => {
        expect(isValidMatchResult({ deltaRR: -12, tierStatus: 'DEMOTE' })).toBe(true);
    });

    it('GIVEN error body (no deltaRR/tierStatus) THEN invalid -> must NOT render green', () => {
        const errorBody = { _embedded: { errors: [{ message: 'Roster must be LOCKED' }] } };
        expect(isValidMatchResult(errorBody)).toBe(false);
    });

    it('GIVEN deltaRR missing or non-numeric THEN invalid', () => {
        expect(isValidMatchResult({ tierStatus: 'MAINTAINED' })).toBe(false);
        expect(isValidMatchResult({ deltaRR: 'not-a-number', tierStatus: 'MAINTAINED' })).toBe(false);
        expect(isValidMatchResult({ deltaRR: NaN, tierStatus: 'MAINTAINED' })).toBe(false);
    });

    it('GIVEN null/undefined body THEN invalid', () => {
        expect(isValidMatchResult(null)).toBe(false);
        expect(isValidMatchResult(undefined)).toBe(false);
        expect(isValidMatchResult({})).toBe(false);
    });
});

describe('resolveHalUrl (follow links, never rebuild routes)', () => {
    it('GIVEN an absolute cross-service href THEN used verbatim (frontend need not know the host)', () => {
        expect(resolveHalUrl('http://analytics.internal/api/v1/matches/submit'))
            .toBe('http://analytics.internal/api/v1/matches/submit');
        expect(resolveHalUrl('https://svc.gcp.example/submit'))
            .toBe('https://svc.gcp.example/submit');
    });

    it('GIVEN a service-relative href THEN prefixed with the roster service base', () => {
        const out = resolveHalUrl('/api/v1/rosters/r-101/lock');
        expect(out.endsWith('/api/v1/rosters/r-101/lock')).toBe(true);
        expect(out).not.toBe('/api/v1/rosters/r-101/lock'); // something was prefixed
    });
});

describe('Captain transfer (follows _links.transfer_captain)', () => {
    const rosterSeenByCaptain = {
        id: 'r-101', captainId: 'p-001', mapName: 'Ascent', status: 'DRAFT',
        members: [
            { slot: 1, playerId: 'p-001', agentKey: 'jett', roleType: 'CAPTAIN' },
            { slot: 2, playerId: 'p-002', agentKey: 'omen', roleType: 'PLAYER' }
        ],
        _links: { transfer_captain: { href: '/api/v1/rosters/r-101/captain', method: 'PUT' } }
    };
    const rosterAfterTransfer = { ...rosterSeenByCaptain, captainId: 'p-002', _links: {} };

    const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status });
    const transferButton = (playerId) => document.querySelector(`[data-transfer-to="${playerId}"]`);

    beforeEach(() => {
        document.body.innerHTML = `
            <div id="roster-header"></div>
            <div id="agents-grid"></div>
            <div id="hateoas-actions"></div>
        `;
        localStorage.setItem('jwt_token', 'jwt-token-for-ProGamer#EUW');
        vi.stubGlobal('fetch', vi.fn());
        vi.stubGlobal('alert', vi.fn());
    });

    afterEach(() => {
        localStorage.clear();
        vi.unstubAllGlobals();
    });

    it('GIVEN transfer_captain link THEN offers the role to other members only', () => {
        renderRosterUI(rosterSeenByCaptain);
        expect(transferButton('p-002')).not.toBeNull();
        expect(transferButton('p-001')).toBeNull();
    });

    it('GIVEN no transfer_captain link THEN renders no transfer buttons', () => {
        renderRosterUI(rosterAfterTransfer);
        expect(document.querySelector('[data-transfer-to]')).toBeNull();
    });

    it('GIVEN 200 OK THEN sends PUT to the link and re-reads the roster', async () => {
        fetch.mockResolvedValueOnce(jsonResponse(200, rosterSeenByCaptain));
        await loadRoster();
        fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
        fetch.mockResolvedValueOnce(jsonResponse(200, rosterAfterTransfer));

        transferButton('p-002').click();
        await vi.waitFor(() => expect(transferButton('p-002')).toBeNull());

        const [url, options] = fetch.mock.calls[1];
        expect(url).toBe(resolveHalUrl('/api/v1/rosters/r-101/captain'));
        expect(options.method).toBe('PUT');
        expect(options.headers['X-Player-Id']).toBe('p-001');
        expect(JSON.parse(options.body)).toEqual({ newCaptainId: 'p-002' });
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(alert).not.toHaveBeenCalled();
    });

    it.each([
        [400, 'newCaptainId must differ from the current captain ID'],
        [403, 'Only roster captain (p-003) can perform this action'],
        [409, 'Cannot transfer captain when roster status is LOCKED']
    ])('GIVEN %i from the API THEN shows the server message and keeps the roster', async (status, message) => {
        fetch.mockResolvedValueOnce(jsonResponse(200, rosterSeenByCaptain));
        await loadRoster();
        fetch.mockResolvedValueOnce(jsonResponse(status, { code: 'ANY_CODE', message }));

        transferButton('p-002').click();
        await vi.waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining(message)));

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(transferButton('p-002')).not.toBeNull();
    });
});

describe('Cloud pre-warm', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('GIVEN cloud service URLs THEN calls /api/v1/health of both services', async () => {
        vi.stubEnv('VITE_ROSTER_SERVICE_URL', 'https://roster.example');
        vi.stubEnv('VITE_ANALYTICS_SERVICE_URL', 'https://analytics.example');
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null)));
        vi.resetModules();
        const { prewarmCloudServices } = await import('./main.js');

        prewarmCloudServices();

        expect(fetch.mock.calls.map(([url]) => url)).toEqual([
            'https://roster.example/api/v1/health',
            'https://analytics.example/api/v1/health'
        ]);
    });
});
