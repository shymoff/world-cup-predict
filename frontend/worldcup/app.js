const { useState, useEffect, useMemo, useRef } = React;

const API = "/api";

// Rozgrywki brane z adresu (?t=<slug>). Bez parametru - mundial, zeby stare linki dzialaly.
const TOURNAMENT = new URLSearchParams(window.location.search).get("t") || "worldcup";

// Liga Narodow ma wygladac jak strona glowna ParlayHub (patrz body.theme-hub w styles.css) -
// MS 2026 zostaje przy dotychczasowym stylu. Rozpoznajemy po slugu (np. "nations2026"), a nie
// dopiero po nazwie z API, zeby motyw byl poprawny juz na ekranie logowania, nie tylko po nim.
if (/^nations/i.test(TOURNAMENT)) {
    document.body.classList.add("theme-hub");
}

// Doklada ?tournament=<slug> do sciezek zaleznych od rozgrywek.
function scoped(path) {
    return `${path}${path.includes("?") ? "&" : "?"}tournament=${encodeURIComponent(TOURNAMENT)}`;
}

// Fetch z dolaczonym tokenem JWT. Na 401 czysci sesje i wraca do logowania.
function api(path, options = {}) {
    const token = localStorage.getItem("wc_token");
    const headers = { ...(options.headers || {}) };
    if (token) headers["Authorization"] = "Bearer " + token;
    return fetch(path, { ...options, headers }).then((res) => {
        if (res.status === 401) {
            localStorage.removeItem("wc_token");
            localStorage.removeItem("wc_user");
            localStorage.removeItem("wc_admin");
            window.dispatchEvent(new Event("wc-logout"));
        }
        return res;
    });
}

// URL flagi z flagcdn.com na podstawie kodu ISO (np. "pl", "gb-sct")
function flagUrl(code) {
    return `https://flagcdn.com/w40/${code}.png`;
}

const DNI = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const MIESIACE = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca",
    "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];

// "2026-06-11" -> { weekday: "czwartek", label: "11 czerwca 2026" }
function formatDate(iso) {
    const [y, mo, d] = iso.split("-").map(Number);
    const dt = new Date(y, mo - 1, d);
    return {
        weekday: DNI[dt.getDay()],
        label: `${d} ${MIESIACE[mo - 1]} ${y}`,
    };
}

// Godzina startu meczu w czasie polskim (Europe/Warsaw).
// Przegladarka sama uwzglednia strefy i zmiane czasu na podstawie momentu UTC.
function kickoffInfo(iso, slateDate) {
    const dt = new Date(iso);
    const pl = new Intl.DateTimeFormat("pl-PL",
        { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" }).format(dt);
    // Jesli w Polsce to juz kolejny dzien wzgledem dnia meczowego (mecz nad ranem) - zaznacz date.
    const plIso = new Intl.DateTimeFormat("en-CA",
        { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Warsaw" }).format(dt);
    let nextDay = null;
    if (plIso !== slateDate) {
        const [, mm, dd] = plIso.split("-");
        nextDay = `${dd}.${mm}`;
    }
    return { pl, nextDay };
}

// Polska odmiana slowa "mecz": 1 mecz, 2-4 mecze, 5+ meczow
function meczeWord(n) {
    if (n === 1) return "mecz";
    const ten = n % 10, hundred = n % 100;
    if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return "mecze";
    return "meczów";
}

function Flag({ code, name, crest }) {
    // Kluby maja herb pod wlasnym adresem; reprezentacje - flage wyliczana z kodu ISO.
    return <img className={"flag" + (crest ? " crest" : "")} src={crest || flagUrl(code)} alt={name} title={name} loading="lazy" />;
}

// ---- Typy innych uzytkownikow na zablokowany mecz (widoczne dopiero po jego rozpoczeciu) ----
function OthersPredictions({ match }) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [predictions, setPredictions] = useState(null);
    const [error, setError] = useState(false);

    async function toggle() {
        if (open) {
            setOpen(false);
            return;
        }
        setOpen(true);
        if (predictions === null) {
            setLoading(true);
            const res = await api(`${API}/matches/${match.id}/predictions`);
            if (res.ok) {
                setPredictions(await res.json());
            } else {
                setError(true);
            }
            setLoading(false);
        }
    }

    function advancingName(code) {
        if (code === match.team1Code) return match.team1Name;
        if (code === match.team2Code) return match.team2Name;
        return null;
    }

    return (
        <div className="others-predictions">
            <button type="button" className="btn btn-others" onClick={toggle}>
                {open ? "Ukryj typy innych" : "Pokaż typy innych"}
            </button>
            {open && (
                <div className="others-list">
                    {loading && <span className="others-hint">Wczytywanie…</span>}
                    {error && <span className="others-hint">Nie udało się wczytać typów.</span>}
                    {predictions && predictions.length === 0 && (
                        <span className="others-hint">Nikt jeszcze nie obstawił tego meczu.</span>
                    )}
                    {predictions && predictions.map((p) => (
                        <div key={p.username} className="other-prediction">
                            <span className="other-username">{p.username}</span>
                            <span className="other-result">
                                <span className="other-score">
                                    {p.score1}:{p.score2}
                                    {p.advancingCode && advancingName(p.advancingCode)
                                        ? ` (awans: ${advancingName(p.advancingCode)})`
                                        : ""}
                                </span>
                                {p.pointsEarned != null && (
                                    <span className={"other-points" + (p.pointsEarned > 0 ? " hit" : "")}>
                                        {p.pointsEarned > 0 ? `+${p.pointsEarned} pkt` : "0 pkt"}
                                    </span>
                                )}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ---- Pojedynczy mecz z edycja wyniku ----
function MatchRow({ match, onSaved }) {
    const [s1, setS1] = useState(match.score1 ?? "");
    const [s2, setS2] = useState(match.score2 ?? "");
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);

    useEffect(() => {
        setS1(match.score1 ?? "");
        setS2(match.score2 ?? "");
    }, [match.score1, match.score2]);

    // Po rozpoczeciu meczu typowanie jest zablokowane
    const locked = new Date() >= new Date(match.kickoffUtc);

    const dirty =
        String(s1) !== String(match.score1 ?? "") ||
        String(s2) !== String(match.score2 ?? "");
    const bothFilled = s1 !== "" && s2 !== "";

    async function save() {
        if (!bothFilled || locked) return;
        setSaving(true);
        await api(`${API}/matches/${match.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ score1: Number(s1), score2: Number(s2) }),
        });
        setSaving(false);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1500);
        onSaved();
    }

    async function clear() {
        setSaving(true);
        await api(`${API}/matches/${match.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ score1: null, score2: null }),
        });
        setS1("");
        setS2("");
        setSaving(false);
        onSaved();
    }

    function onKey(e) {
        if (e.key === "Enter") save();
    }

    const t = kickoffInfo(match.kickoffUtc, match.date);
    const hasActual = match.actualScore1 != null && match.actualScore2 != null;

    return (
        <div className={"match-row" + (match.played ? " played" : "") + (locked ? " locked" : "")}>
            <div className="match-group">
                <span className="kick">🕑 {t.pl}{t.nextDay ? ` (${t.nextDay})` : ""}</span>
                <span className="dot">·</span>
                <span className="grp">Grupa {match.groupName}</span>
                {hasActual && (
                    <React.Fragment>
                        <span className="dot">·</span>
                        <span className="actual-result">Wynik: {match.actualScore1}:{match.actualScore2}</span>
                    </React.Fragment>
                )}
                {match.pointsEarned != null && (
                    <span className={"points-badge" + (match.pointsEarned > 0 ? " hit" : "")}>
                        {match.pointsEarned > 0 ? `+${match.pointsEarned} pkt` : "0 pkt"}
                    </span>
                )}
            </div>

            <div className="team home">
                <span className="name">{match.team1Name}</span>
                <Flag code={match.team1Code} name={match.team1Name} crest={match.team1Crest} />
            </div>

            <div className="score-box">
                <input type="number" min="0" value={s1} onKeyDown={onKey} disabled={locked}
                       onChange={(e) => setS1(e.target.value)} />
                <span className="sep">:</span>
                <input type="number" min="0" value={s2} onKeyDown={onKey} disabled={locked}
                       onChange={(e) => setS2(e.target.value)} />
            </div>

            <div className="team away">
                <Flag code={match.team2Code} name={match.team2Name} crest={match.team2Crest} />
                <span className="name">{match.team2Name}</span>
            </div>

            <div className="row-actions">
                {locked ? (
                    <React.Fragment>
                        <span className="locked-badge">🔒 Zakłady zamknięte</span>
                        <OthersPredictions match={match} />
                    </React.Fragment>
                ) : (
                    <React.Fragment>
                        <button className="btn btn-save" disabled={!bothFilled || !dirty || saving}
                                onClick={save}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </button>
                        {match.played && (
                            <button className="btn btn-clear" disabled={saving} onClick={clear}>
                                Wyczyść
                            </button>
                        )}
                        {justSaved && <span className="saved-badge">✓ zapisano</span>}
                    </React.Fragment>
                )}
            </div>
        </div>
    );
}

// ---- Sekcja jednego dnia z meczami ----
function DayCard({ date, matches, onSaved }) {
    const { weekday, label } = formatDate(date);
    return (
        <div className="day-card" id={"day-" + date}>
            <h2>
                <span className="weekday">{weekday}</span>
                <span className="day-label">{label}</span>
                <span className="day-count">{matches.length} {meczeWord(matches.length)}</span>
            </h2>
            {matches.map((m) => (
                <MatchRow key={m.id} match={m} onSaved={onSaved} />
            ))}
        </div>
    );
}

// ---- Ranking wszystkich zarejestrowanych uzytkownikow ----
const MEDAL_IMAGES = { 2: "2nd_medal.png", 3: "3rd_medal.png" };

// Puchar za 1. miejsce dobierany po nazwie rozgrywek (te same reguly co polka z trofeami na
// stronie glownej, landing.js). Brak dopasowania = zwykly zloty medal.
const TROPHY_IMAGES = [
    { match: /mistrzostwa świata|mundial/i, image: "mundial_trophy.png" },
    { match: /euro/i, image: "euro_trophy.png" },
    { match: /liga narodów|nations/i, image: "nations_league_trophy.png" },
    { match: /klubowe|club/i, image: "club_world_club_trophy.png" },
    { match: /liga mistrzów|champions/i, image: "ucl_trophy.png" },
];

function trophyImageFor(tournamentName) {
    const found = TROPHY_IMAGES.find((t) => t.match.test(tournamentName));
    return found ? found.image : null;
}

function Leaderboard({ me, tournamentName }) {
    const trophyImage = trophyImageFor(tournamentName);

    const [entries, setEntries] = useState(null);

    useEffect(() => {
        api(scoped(`${API}/leaderboard`)).then((res) => {
            if (!res.ok) return;
            res.json().then(setEntries);
        });
    }, []);

    if (entries === null) {
        return <div className="loading">Ładowanie rankingu…</div>;
    }

    return (
        <React.Fragment>
            <div className="leaderboard">
            <table className="leaderboard-table">
                <thead>
                    <tr>
                        <th className="lb-rank">#</th>
                        <th>Użytkownik</th>
                        <th className="lb-points">Punkty</th>
                    </tr>
                </thead>
                <tbody>
                    {entries.map((e, i) => {
                        const isLast = i === entries.length - 1 && entries.length > 1;
                        return (
                            <tr key={e.username}
                                className={(e.username === me ? "me " : "") + (isLast ? "last " : "") + "lb-clickable"}
                                title={`Zobacz gablotę: ${e.username}`}
                                onClick={() => { window.location.href = `/account?user=${encodeURIComponent(e.username)}`; }}>
                                <td className="lb-rank">
                                    {i === 0 && trophyImage ? (
                                        <img src={trophyImage} alt="1. miejsce" className="trophy-icon" />
                                    ) : i === 0 ? "🥇" : MEDAL_IMAGES[i + 1] ? (
                                        <img src={MEDAL_IMAGES[i + 1]} alt={`${i + 1}. miejsce`} className="trophy-icon" />
                                    ) : i + 1}
                                </td>
                                <td className="lb-name">
                                    {e.username}
                                    {e.username === me && <span className="you-badge">Ty</span>}
                                    {isLast && <span className="sponsor-badge">Sponsor nagród</span>}
                                </td>
                                <td className="lb-points">{e.points}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            </div>
            <div className="prize-card">
                <h2>🎁 Nagroda</h2>
                <p className="prize-text">
                    Za zajęcie <strong>pierwszego miejsca</strong> do wygrania są
                    <strong> 2 złote</strong> oraz <strong>2 piwa</strong>! 🍺
                </p>
                <img src="piwka.png" alt="Piwa - nagroda" className="prize-img" />
                <p className="prize-sponsor">
                    Sponsorem nagród jest <strong>SKLEP SKOLIM</strong>.
                </p>
            </div>
        </React.Fragment>
    );
}

// ---- Typy innych uzytkownikow na mistrza (widoczne dopiero po zablokowaniu typowania) ----
function OthersChampionPicks({ teams }) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [picks, setPicks] = useState(null);
    const [error, setError] = useState(false);

    async function toggle() {
        if (open) {
            setOpen(false);
            return;
        }
        setOpen(true);
        if (picks === null) {
            setLoading(true);
            const res = await api(scoped(`${API}/champion/all`));
            if (res.ok) {
                setPicks(await res.json());
            } else {
                setError(true);
            }
            setLoading(false);
        }
    }

    function teamName(code) {
        const t = teams.find((t) => t.code === code);
        return t ? t.name : code;
    }

    return (
        <div className="others-predictions">
            <button type="button" className="btn btn-others" onClick={toggle}>
                {open ? "Ukryj typy innych" : "Pokaż typy innych"}
            </button>
            {open && (
                <div className="others-list">
                    {loading && <span className="others-hint">Wczytywanie…</span>}
                    {error && <span className="others-hint">Nie udało się wczytać typów.</span>}
                    {picks && picks.length === 0 && (
                        <span className="others-hint">Nikt jeszcze nie wybrał mistrza.</span>
                    )}
                    {picks && picks.map((p) => (
                        <div key={p.username} className="other-prediction">
                            <span className="other-username">{p.username}</span>
                            <span className="other-result">
                                <span className="other-score">
                                    <Flag code={p.code} name={teamName(p.code)} /> {teamName(p.code)}
                                </span>
                                {p.pointsEarned != null && (
                                    <span className={"other-points" + (p.pointsEarned > 0 ? " hit" : "")}>
                                        {p.pointsEarned > 0 ? `+${p.pointsEarned} pkt` : "0 pkt"}
                                    </span>
                                )}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ---- Typ na mistrza turnieju (15 pkt za trafienie) ----
function ChampionPicker() {
    const [data, setData] = useState(null);
    const [pick, setPick] = useState("");
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);

    function load() {
        api(scoped(`${API}/champion`)).then((res) => {
            if (!res.ok) return;
            res.json().then((d) => {
                setData(d);
                setPick(d.pick ?? "");
            });
        });
    }

    useEffect(() => { load(); }, []);

    async function save(code) {
        setSaving(true);
        const res = await api(scoped(`${API}/champion`), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: code || null }),
        });
        setSaving(false);
        if (res.ok) {
            setJustSaved(true);
            setTimeout(() => setJustSaved(false), 1500);
            res.json().then(setData);
        }
    }

    function onPick(e) {
        const code = e.target.value;
        setPick(code);
        save(code);
    }

    function clear() {
        setPick("");
        save("");
    }

    if (data === null) {
        return <div className="loading">Ładowanie…</div>;
    }

    const { teams, locked, actualChampion, pointsEarned } = data;
    const pickedTeam = teams.find((t) => t.code === pick);
    const championTeam = teams.find((t) => t.code === actualChampion);

    return (
        <div className="champion-card">
            <h2>🏆 Typ na zwycięzcę rozgrywek</h2>
            <p className="champion-info">
                Wybierz drużynę, która Twoim zdaniem wygra te rozgrywki.
                Za trafiony typ otrzymasz <strong>15 punktów</strong> tuż po finale.
            </p>

            {actualChampion && (
                <div className="champion-result">
                    <span>Mistrz turnieju:</span>
                    {championTeam && <Flag code={championTeam.code} name={championTeam.name} crest={championTeam.crestUrl} />}
                    <strong>{championTeam ? championTeam.name : actualChampion}</strong>
                    <span className={"points-badge" + (pointsEarned > 0 ? " hit" : "")}>
                        {pointsEarned > 0 ? `+${pointsEarned} pkt` : "0 pkt"}
                    </span>
                </div>
            )}

            <div className="champion-picker">
                {pickedTeam && <Flag code={pickedTeam.code} name={pickedTeam.name} crest={pickedTeam.crestUrl} />}
                <select value={pick} disabled={locked || saving} onChange={onPick}>
                    <option value="">— wybierz drużynę —</option>
                    {teams.map((t) => (
                        <option key={t.code} value={t.code}>{t.name}</option>
                    ))}
                </select>

                {locked ? (
                    <span className="locked-badge">🔒 Typowanie zamknięte</span>
                ) : (
                    <React.Fragment>
                        {pick && (
                            <button className="btn btn-clear" disabled={saving} onClick={clear}>
                                Wyczyść
                            </button>
                        )}
                        {justSaved && <span className="saved-badge">✓ zapisano</span>}
                    </React.Fragment>
                )}
            </div>

            {locked && <OthersChampionPicks teams={teams} />}
        </div>
    );
}

// ---- Pojedynczy mecz fazy pucharowej (wynik + przy remisie wskazanie awansu) ----
function KnockoutMatchRow({ match, onSaved }) {
    const [s1, setS1] = useState(match.score1 ?? "");
    const [s2, setS2] = useState(match.score2 ?? "");
    const [adv, setAdv] = useState(match.advancing ?? "");
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);

    useEffect(() => {
        setS1(match.score1 ?? "");
        setS2(match.score2 ?? "");
        setAdv(match.advancing ?? "");
    }, [match.score1, match.score2, match.advancing]);

    // Drużyny pucharowe są znane dopiero po fazie grupowej - do tego czasu nie da się typować.
    const teamsKnown = !!(match.team1Code && match.team2Code);
    const locked = !teamsKnown || new Date() >= new Date(match.kickoffUtc);
    const bothFilled = s1 !== "" && s2 !== "";
    const isDraw = bothFilled && Number(s1) === Number(s2);
    // Pojedynczy mecz: awans wskazuje sie tylko przy remisie (karne). Dwumecz: w pierwszym meczu
    // nigdy, w rewanzu zawsze - bo o awansie decyduje suma bramek, a nie wynik rewanzu.
    const needsAdvancing = match.leg === 2 ? teamsKnown : !match.leg && isDraw;
    const advToSave = needsAdvancing ? adv : "";
    const complete = bothFilled && (!needsAdvancing || adv !== "");

    const dirty =
        String(s1) !== String(match.score1 ?? "") ||
        String(s2) !== String(match.score2 ?? "") ||
        String(advToSave) !== String(savedAdvancing(match));

    async function save() {
        if (!complete || locked) return;
        setSaving(true);
        await api(`${API}/matches/${match.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                score1: Number(s1),
                score2: Number(s2),
                advancingCode: needsAdvancing ? adv : null,
            }),
        });
        setSaving(false);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1500);
        onSaved();
    }

    async function clear() {
        setSaving(true);
        await api(`${API}/matches/${match.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ score1: null, score2: null, advancingCode: null }),
        });
        setS1("");
        setS2("");
        setAdv("");
        setSaving(false);
        onSaved();
    }

    function onKey(e) {
        if (e.key === "Enter") save();
    }

    const t = kickoffInfo(match.kickoffUtc, match.date);
    const kd = formatDate(match.date);
    const hasActual = match.actualScore1 != null && match.actualScore2 != null;
    const actualAdvName = match.actualAdvancing === match.team1Code ? match.team1Name
        : match.actualAdvancing === match.team2Code ? match.team2Name : null;

    return (
        <div className={"match-row knockout-row" + (match.played ? " played" : "") + (locked ? " locked" : "")}>
            <div className="match-group">
                <span className="kdate">📅 {kd.weekday}, {kd.label}</span>
                <span className="dot">·</span>
                <span className="kick">🕑 {t.pl}</span>
                <span className="dot">·</span>
                <span className="grp">{match.leg === 1 ? "Pierwszy mecz" : match.leg === 2 ? "Rewanż" : "Faza pucharowa"}</span>
                {hasActual && (
                    <React.Fragment>
                        <span className="dot">·</span>
                        <span className="actual-result">
                            Wynik: {match.actualScore1}:{match.actualScore2}
                            {actualAdvName ? ` (awans: ${actualAdvName})` : ""}
                        </span>
                    </React.Fragment>
                )}
                {match.pointsEarned != null && (
                    <span className={"points-badge" + (match.pointsEarned > 0 ? " hit" : "")}>
                        {match.pointsEarned > 0 ? `+${match.pointsEarned} pkt` : "0 pkt"}
                    </span>
                )}
            </div>

            <div className="team home">
                <span className={"name" + (match.team1Code ? "" : " tbd")}>{match.team1Name || "do ustalenia"}</span>
                {match.team1Code && <Flag code={match.team1Code} name={match.team1Name} crest={match.team1Crest} />}
            </div>

            <div className="score-box">
                <input type="number" min="0" value={s1} onKeyDown={onKey} disabled={locked}
                       onChange={(e) => setS1(e.target.value)} />
                <span className="sep">:</span>
                <input type="number" min="0" value={s2} onKeyDown={onKey} disabled={locked}
                       onChange={(e) => setS2(e.target.value)} />
            </div>

            <div className="team away">
                {match.team2Code && <Flag code={match.team2Code} name={match.team2Name} crest={match.team2Crest} />}
                <span className={"name" + (match.team2Code ? "" : " tbd")}>{match.team2Name || "do ustalenia"}</span>
            </div>

            {needsAdvancing && (
                <div className="advancing-pick">
                    <span className="advancing-label">{match.leg === 2 ? "Kto awansuje z dwumeczu?" : "Kto awansuje po karnych?"}</span>
                    <div className="advancing-options">
                        <button type="button" disabled={locked}
                                className={"adv-btn" + (adv === match.team1Code ? " active" : "")}
                                onClick={() => setAdv(match.team1Code)}>
                            <Flag code={match.team1Code} name={match.team1Name} crest={match.team1Crest} />
                            {match.team1Name}
                        </button>
                        <button type="button" disabled={locked}
                                className={"adv-btn" + (adv === match.team2Code ? " active" : "")}
                                onClick={() => setAdv(match.team2Code)}>
                            <Flag code={match.team2Code} name={match.team2Name} crest={match.team2Crest} />
                            {match.team2Name}
                        </button>
                    </div>
                </div>
            )}

            <div className="row-actions">
                {!teamsKnown ? (
                    <span className="locked-badge">⏳ Drużyny do ustalenia</span>
                ) : locked ? (
                    <React.Fragment>
                        <span className="locked-badge">🔒 Zakłady zamknięte</span>
                        <OthersPredictions match={match} />
                    </React.Fragment>
                ) : (
                    <React.Fragment>
                        <button className="btn btn-save" disabled={!complete || !dirty || saving}
                                onClick={save}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </button>
                        {match.played && (
                            <button className="btn btn-clear" disabled={saving} onClick={clear}>
                                Wyczyść
                            </button>
                        )}
                        {justSaved && <span className="saved-badge">✓ zapisano</span>}
                        {bothFilled && needsAdvancing && adv === "" && (
                            <span className="advancing-hint">Wskaż drużynę awansującą</span>
                        )}
                    </React.Fragment>
                )}
            </div>
        </div>
    );
}

// Zapisany osobny typ na awans: w rewanzu zawsze, w pojedynczym meczu tylko przy remisie.
function savedAdvancing(match) {
    const drawSaved = match.score1 != null && match.score1 === match.score2;
    return (match.leg === 2 || (!match.leg && drawSaved)) ? (match.advancing ?? "") : "";
}

// ---- Dwumecz: mecz i rewanz razem, z suma bramek z perspektywy gospodarza pierwszego meczu ----
function TwoLegTie({ first, second, onSaved }) {
    const firstPlayed = first.actualScore1 != null;
    const secondPlayed = second.actualScore1 != null;
    const sum1 = (first.actualScore1 ?? 0) + (second.actualScore2 ?? 0);
    const sum2 = (first.actualScore2 ?? 0) + (second.actualScore1 ?? 0);
    const advancing = second.actualAdvancing === first.team1Code ? first.team1Name : first.team2Name;

    return (
        <div className="tie">
            <div className="tie-head">
                <span className="tie-teams">
                    {first.team1Name || "do ustalenia"} – {first.team2Name || "do ustalenia"}
                </span>
                {firstPlayed && (
                    <span className="tie-score">
                        {secondPlayed ? "Suma" : "Po pierwszym meczu"}: <strong>{sum1}:{sum2}</strong>
                    </span>
                )}
                {secondPlayed && second.actualAdvancing && (
                    <span className="tie-advancing">
                        Awans: {advancing}{sum1 === sum2 ? " (karne)" : ""}
                    </span>
                )}
            </div>
            <KnockoutMatchRow match={first} onSaved={onSaved} />
            <KnockoutMatchRow match={second} onSaved={onSaved} />
        </div>
    );
}

// ---- Faza pucharowa: typ na mistrza + mecze pogrupowane wg rund ----
const RUNDY_PUCHAROWE = ["1/16", "1/8", "Ćwierćfinał", "Półfinał", "Mecz o 3. miejsce", "Finał"];

function KnockoutStage({ matches, onSaved }) {
    const byRound = useMemo(() => {
        const map = new Map();
        matches.forEach((m) => {
            if (!map.has(m.roundName)) map.set(m.roundName, []);
            map.get(m.roundName).push(m);
        });
        return map;
    }, [matches]);

    // Tylko rundy, ktore maja juz mecze - znane w ustalonej kolejnosci, nieznane na koncu
    const rounds = useMemo(() => {
        const known = RUNDY_PUCHAROWE.filter((r) => byRound.has(r));
        const other = [...byRound.keys()].filter((r) => !RUNDY_PUCHAROWE.includes(r));
        return [...known, ...other];
    }, [byRound]);

    return (
        <div className="knockout">
            <ChampionPicker />
            <div className="knockout-rules">
                <h2>📋 Punktacja fazy pucharowej</h2>
                <ul>
                    <li><strong>4 pkt</strong> — dokładny wynik (czyli też trafiony awans)</li>
                    <li><strong>3 pkt</strong> — dokładny remis, ale zły typ drużyny awansującej</li>
                    <li><strong>2 pkt</strong> — niedokładny wynik, ale trafiony awans</li>
                    <li><strong>1 pkt</strong> — niedokładny remis i zły typ drużyny awansującej</li>
                </ul>
                {matches.some((m) => m.leg) && (
                    <React.Fragment>
                        <h3>Dwumecze</h3>
                        <ul>
                            <li><strong>3 pkt</strong> — dokładny wynik meczu</li>
                            <li><strong>1 pkt</strong> — trafione rozstrzygnięcie (wygrana lub remis)</li>
                            <li><strong>+2 pkt</strong> — trafiony awans z pary, typowany przy rewanżu</li>
                        </ul>
                    </React.Fragment>
                )}
            </div>
            {rounds.length === 0 ? (
                <div className="knockout-section"><p className="knockout-placeholder">Mecze fazy pucharowej nie zostały jeszcze dodane. Pojawią się tutaj, gdy będą znane pary.</p></div>
            ) : (
                rounds.map((runda) => (
                    <div className="knockout-section" key={runda}>
                        <h2>{runda}</h2>
                        {byRound.get(runda).map((m) => {
                            const other = m.leg && matches.find((x) => x.id === m.otherLegId);
                            if (!other) return <KnockoutMatchRow key={m.id} match={m} onSaved={onSaved} />;
                            // Rewanz rysuje sie razem z pierwszym meczem
                            return m.leg === 1
                                ? <TwoLegTie key={m.id} first={m} second={other} onSaved={onSaved} />
                                : null;
                        })}
                    </div>
                ))
            )}
        </div>
    );
}

// ---- Aplikacja (dla zalogowanego uzytkownika) ----
function App({ user, onLogout }) {
    const [matches, setMatches] = useState([]);
    const [groupFilter, setGroupFilter] = useState("ALL");
    const [loading, setLoading] = useState(true);
    const [chosenTab, setTab] = useState("matches"); // "matches" | "knockout" | "leaderboard" | "admin"

    // Flaga tylko do pokazania zakladki - o dostepie decyduje serwer przy kazdym zadaniu.
    const isAdmin = localStorage.getItem("wc_admin") === "true";

    // Nazwa rozgrywek do naglowka - bez niej strona zawsze glosila "Mistrzostwa Świata"
    const [tournamentName, setTournamentName] = useState("Rozgrywki");

    useEffect(() => {
        api(`${API}/tournaments`).then((res) => {
            if (!res.ok) return;
            res.json().then((list) => {
                const current = list.find((t) => t.slug === TOURNAMENT);
                if (current) {
                    setTournamentName(current.name);
                    document.title = `${current.name} — ParlayHub`;
                }
            });
        });
    }, []);

    async function loadAll() {
        const res = await api(scoped(`${API}/matches`));
        if (!res.ok) return; // np. 401 - obsluzone globalnie (powrot do logowania)
        setMatches(await res.json());
        setLoading(false);
    }

    useEffect(() => { loadAll(); }, []);

    // Co 30 s odswiezamy widok, aby mecze rozpoczynajace sie "na zywo" same sie zablokowaly
    const [, setTick] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setTick((x) => x + 1), 30000);
        return () => clearInterval(id);
    }, []);

    // Mecze fazy grupowej (zakladka "Mecze") oraz pucharowej (zakladka "Faza pucharowa")
    const groupMatches = useMemo(() => matches.filter((m) => !m.roundName), [matches]);
    const koMatches = useMemo(() => matches.filter((m) => m.roundName), [matches]);

    // Rozgrywki bez fazy grupowej (np. Liga Mistrzow) nie maja zakladki "Mecze" - startuja od pucharowej
    const hasGroupStage = groupMatches.length > 0;
    const tab = chosenTab === "matches" && !hasGroupStage ? "knockout" : chosenTab;

    const groups = useMemo(
        () => [...new Set(groupMatches.map((m) => m.groupName))].sort(),
        [groupMatches]
    );

    const filtered = useMemo(
        () => (groupFilter === "ALL"
            ? groupMatches
            : groupMatches.filter((m) => m.groupName === groupFilter)),
        [groupMatches, groupFilter]
    );

    // Grupowanie po dacie z zachowaniem kolejnosci chronologicznej
    const byDate = useMemo(() => {
        const map = new Map();
        filtered.forEach((m) => {
            if (!map.has(m.date)) map.set(m.date, []);
            map.get(m.date).push(m);
        });
        return [...map.entries()]; // [ [date, [matches]], ... ]
    }, [filtered]);

    // Dzien "na teraz": pierwszy, w ktorym jest mecz jeszcze trwajacy lub przed nami
    // (mecz liczymy jako trwajacy ok. 3 h od startu); gdy wszystkie sie odbyly - ostatni dzien.
    const currentDate = (() => {
        const now = Date.now();
        const upcoming = byDate.find(([, ms]) =>
            ms.some((m) => new Date(m.kickoffUtc).getTime() + 3 * 3600 * 1000 > now));
        return upcoming ? upcoming[0] : (byDate.length ? byDate[byDate.length - 1][0] : null);
    })();

    function scrollToCurrent(smooth) {
        const el = currentDate && document.getElementById("day-" + currentDate);
        if (el) el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    }

    // Przy pierwszym wejsciu na zakladke "Mecze" przewin do dzisiejszego/najblizszego dnia
    const didInitialScroll = useRef(false);
    useEffect(() => {
        if (loading || tab !== "matches" || didInitialScroll.current || !currentDate) return;
        didInitialScroll.current = true;
        scrollToCurrent(false);
    }, [loading, tab, currentDate]);

    const playedCount = matches.filter((m) => m.played).length;
    const playedPct = matches.length ? Math.round((playedCount / matches.length) * 100) : 0;

    if (loading) {
        return <div className="loading">Ładowanie meczów…</div>;
    }

    return (
        <div>
            <header className="app-header">
                <div className="topbar">
                    <a className="brand" href="/" title="Wróć na stronę główną ParlayHub">
                        <img src="/logo.png" alt="ParlayHub" className="logo-mark" />
                    </a>
                    <div className="userbar">
                        <a className="user-chip user-chip-btn" href="/account" title="Twoje konto na ParlayHub">
                            <span className="user-avatar">{user.charAt(0).toUpperCase()}</span>
                            {user}
                        </a>
                        <button className="btn btn-clear" onClick={onLogout}>Wyloguj</button>
                    </div>
                </div>

                <h1>⚽ {tournamentName}</h1>
                <p className="tagline">Typuj wyniki • {matches.length} {meczeWord(matches.length)}</p>
                <div className="progress">
                    <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${playedPct}%` }} />
                    </div>
                    <span className="progress-label">{playedCount} / {matches.length} typów</span>
                </div>
            </header>

            <div className="container">
                <div className="tab-bar-wrap">
                    <div className="tab-bar">
                        {hasGroupStage && (
                            <button className={"chip wide" + (tab === "matches" ? " active" : "")}
                                    onClick={() => setTab("matches")}>⚽ Mecze</button>
                        )}
                        <button className={"chip wide" + (tab === "knockout" ? " active" : "")}
                                onClick={() => setTab("knockout")}>🏁 Faza pucharowa</button>
                        <button className={"chip wide" + (tab === "leaderboard" ? " active" : "")}
                                onClick={() => setTab("leaderboard")}>🏆 Ranking</button>
                        {isAdmin && (
                            <button className={"chip wide" + (tab === "admin" ? " active" : "")}
                                    onClick={() => setTab("admin")}>🛠 Panel</button>
                        )}
                    </div>
                </div>

                {tab === "admin" && isAdmin ? (
                    <AdminPanel />
                ) : tab === "leaderboard" ? (
                    <Leaderboard me={user} tournamentName={tournamentName} />
                ) : tab === "knockout" ? (
                    <KnockoutStage matches={koMatches} onSaved={loadAll} />
                ) : (
                    <React.Fragment>
                        <div className="group-filter">
                            <button className={"chip wide" + (groupFilter === "ALL" ? " active" : "")}
                                    onClick={() => setGroupFilter("ALL")}>Wszystkie</button>
                            {groups.map((g) => (
                                <button key={g}
                                        className={"chip" + (groupFilter === g ? " active" : "")}
                                        onClick={() => setGroupFilter(g)}>{g}</button>
                            ))}
                            <button className="chip wide chip-today" onClick={() => scrollToCurrent(true)}>📅 Dzisiaj</button>
                        </div>

                        {byDate.map(([date, dayMatches]) => (
                            <DayCard key={date} date={date} matches={dayMatches} onSaved={loadAll} />
                        ))}
                    </React.Fragment>
                )}
            </div>

            {matches.some((m) => m.team1Crest || m.team2Crest) && (
                <p className="crest-credit">Herby klubów: Football-Data.org i TheSportsDB</p>
            )}
        </div>
    );
}

// ---- Ekran "serwer sie budzi" (darmowy plan Render usypia po 15 min nieaktywnosci) ----
function WakeScreen() {
    return (
        <div className="login-wrap">
            <div className="login-card wake-card">
                <div className="wake-spinner" />
                <h1>⚽ MŚ 2026 — Predyktor</h1>
                <p className="login-sub">Serwer się uruchamia po dłuższej nieaktywności…</p>
                <p className="wake-sub">To może potrwać do minuty. Strona załaduje się sama.</p>
            </div>
        </div>
    );
}

// Czeka, az backend odpowie na /api/health. Jesli zajmie to dluzej niz 2 s,
// uznajemy, ze instancja sie "budzi" i pokazujemy WakeScreen do skutku.
function useServerWake() {
    const [state, setState] = useState("checking"); // "checking" | "waking" | "ready"

    useEffect(() => {
        let cancelled = false;
        const slowTimer = setTimeout(() => {
            if (!cancelled) setState("waking");
        }, 2000);

        async function waitForServer() {
            while (!cancelled) {
                try {
                    const res = await fetch(`${API}/health`, { cache: "no-store" });
                    if (res.ok) {
                        clearTimeout(slowTimer);
                        if (!cancelled) setState("ready");
                        return;
                    }
                } catch (_) {
                    // serwer jeszcze nie odpowiada - sprobuj ponownie
                }
                await new Promise((r) => setTimeout(r, 3000));
            }
        }

        waitForServer();
        return () => {
            cancelled = true;
            clearTimeout(slowTimer);
        };
    }, []);

    return state;
}

// ---- Korzen: zarzadza sesja (token w localStorage) ----
function Root() {
    const serverState = useServerWake();
    const [user, setUser] = useState(localStorage.getItem("wc_user"));

    useEffect(() => {
        const onLogout = () => setUser(null);
        window.addEventListener("wc-logout", onLogout);
        return () => window.removeEventListener("wc-logout", onLogout);
    }, []);

    function logout() {
        localStorage.removeItem("wc_token");
        localStorage.removeItem("wc_user");
        localStorage.removeItem("wc_admin");
        setUser(null);
    }

    // Logowanie odbywa sie na stronie glownej ParlayHub - tu tylko przekierowanie
    useEffect(() => {
        if (serverState === "ready" && !user) window.location.replace("/");
    }, [serverState, user]);

    if (serverState === "waking") return <WakeScreen />;
    if (serverState === "checking") return null; // krotka chwila - unikamy mrugniecia ekranu

    if (!user) return null; // trwa przekierowanie na strone glowna
    return <App user={user} onLogout={logout} />;
}

ReactDOM.createRoot(document.getElementById("root")).render(<Root />);
