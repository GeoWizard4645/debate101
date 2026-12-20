/**
 * Screw Calculator — estimates where the bubble falls at a tournament and how
 * many teams on the bubble record miss the break.
 *
 * The model is the same one the previous site used: assume each round is a coin
 * flip, so records follow a binomial distribution over the prelim rounds, then
 * fill break slots from the top record down. It is a rough instrument and the
 * page says so.
 *
 * Partial breaks (partial triples, doubles, octas, ...): a runoff clears every
 * team on the cut record (no one is screwed on it). The cut is the deepest whole
 * record whose running total still fits in the partial size N. With M teams
 * through and a full bracket of B, the fewest debates that leave a clean bracket
 * is M - B, and the top 2B - M seeds get a bye. If no whole record fits, it
 * falls back to a normal full-bracket bubble.
 */

import { useMemo, useState } from "react";

function nCr(n, r) {
    if (r < 0 || r > n) return 0;
    let out = 1;
    for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
    return out;
}

// n = entries that advance, b = the full bracket the partial feeds into.
// byes = 2b - n. Full brackets have n = b and no byes.
const BREAK_OPTIONS = [
    { label: "Triples (64)", n: 64, b: 64 },
    { label: "Partial Triples (96)", n: 96, b: 64 },
    { label: "Doubles (32)", n: 32, b: 32 },
    { label: "Partial Doubles (48)", n: 48, b: 32 },
    { label: "Octas (16)", n: 16, b: 16 },
    { label: "Partial Octas (24)", n: 24, b: 16 },
    { label: "Quarters (8)", n: 8, b: 8 },
    { label: "Partial Quarters (12)", n: 12, b: 8 },
    { label: "Semis (4)", n: 4, b: 4 },
    { label: "Partial Semis (6)", n: 6, b: 4 },
    { label: "Finals (2)", n: 2, b: 2 },
];

const ROUND_NAMES = { 64: "triples", 32: "doubles", 16: "octas", 8: "quarters", 4: "semis", 2: "finals" };

const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);
const pct = (n, total) => `${((n / total) * 100).toFixed(1)}%`;

export default function Screw() {
    const [entries, setEntries] = useState(120);
    const [rounds, setRounds] = useState(6);
    const [optionIdx, setOptionIdx] = useState(2);
    const [ran, setRan] = useState(false);

    const result = useMemo(() => {
        const { n: breakSize, b: bracket } = BREAK_OPTIONS[optionIdx];
        const isPartialOption = breakSize > bracket;

        const distribution = [];
        for (let wins = rounds; wins >= 0; wins--) {
            const prob = nCr(rounds, wins) / Math.pow(2, rounds);
            distribution.push({
                wins,
                losses: rounds - wins,
                count: Math.round(entries * prob * 10) / 10,
                bye: 0,
                clear: 0,
                out: 0,
            });
        }
        const r1 = (x) => Math.round(x * 10) / 10;

        // Partial break: the cut lands on a whole record. Take the deepest record
        // whose running total still fits inside the partial size; everyone at or
        // above it advances. If that field is bigger than the bracket, a runoff
        // trims it with the fewest debates: M - B debates, and the top 2B - M
        // seeds skip it with a bye. Nobody on the cut record is screwed.
        let cutIdx = -1;
        let cutTotal = 0;
        if (isPartialOption) {
            let running = 0;
            for (let i = 0; i < distribution.length; i++) {
                running += distribution[i].count;
                if (running <= breakSize) {
                    cutIdx = i;
                    cutTotal = running;
                } else break;
            }
        }
        const runoff = isPartialOption && cutIdx >= 0 && cutTotal >= bracket;

        if (runoff) {
            const byeTotal = r1(2 * bracket - cutTotal);
            const debates = r1(cutTotal - bracket);
            let byeLeft = byeTotal;
            let byeBubble = null;
            distribution.forEach((item, i) => {
                if (i > cutIdx) {
                    item.out = item.count;
                    return;
                }
                item.bye = r1(Math.min(byeLeft, item.count));
                byeLeft -= item.bye;
                item.clear = r1(item.count - item.bye);
                if (item.bye > 0 && item.clear > 0) {
                    byeBubble = { record: `${item.wins}-${item.losses}`, byes: item.bye, runoff: item.clear };
                }
            });
            const cut = distribution[cutIdx];
            const max = Math.max(...distribution.map((d) => d.count), 1);
            return {
                mode: "runoff", distribution, max, bracket,
                cutRecord: `${cut.wins}-${cut.losses}`,
                cutTotal: r1(cutTotal), byeTotal, debates,
                runoffTeams: r1(debates * 2), byeBubble,
                nextRecord: distribution[cutIdx + 1]
                    ? { record: `${distribution[cutIdx + 1].wins}-${distribution[cutIdx + 1].losses}`, count: distribution[cutIdx + 1].count }
                    : null,
                bubble: null,
            };
        }

        // Full bracket (or a partial that can't be filled cleanly): fill slots from
        // the top record down; whoever is left on the bubble record is screwed.
        let slotsLeft = isPartialOption ? bracket : breakSize;
        let bubble = null;
        for (const item of distribution) {
            if (slotsLeft >= item.count) {
                item.clear = item.count;
                slotsLeft -= item.count;
            } else if (slotsLeft > 0) {
                item.clear = r1(slotsLeft);
                item.out = r1(item.count - slotsLeft);
                bubble = {
                    record: `${item.wins}-${item.losses}`,
                    slots: r1(slotsLeft),
                    atRecord: item.count,
                    screwed: item.out,
                };
                slotsLeft = 0;
            } else {
                item.out = item.count;
            }
        }
        const max = Math.max(...distribution.map((d) => d.count), 1);
        return { mode: "full", distribution, bubble, max, bracket, fallback: isPartialOption };
    }, [entries, rounds, optionIdx]);

    return (
        <div className="page">
            <div className="wrap">
                <header className="page-head">
                    <p className="eyebrow">Tournament math</p>
                    <h1 className="display">Screw <em>Calculator.</em></h1>
                    <p className="lede">
                        Where does the bubble land, and how many teams on that record miss? Assumes every
                        round is a coin flip, which is exactly as crude as it sounds — treat it as a
                        sense of the shape, not a prediction. Partial breaks also show who gets the bye.
                    </p>
                </header>

                <div className="screw-form">
                    <label>
                        <span className="mono">Entries</span>
                        <input type="number" min="2" max="1000" value={entries}
                               onChange={(e) => setEntries(Math.max(2, +e.target.value || 2))} />
                    </label>
                    <label>
                        <span className="mono">Prelim rounds</span>
                        <input type="number" min="1" max="12" value={rounds}
                               onChange={(e) => setRounds(Math.min(12, Math.max(1, +e.target.value || 1)))} />
                    </label>
                    <label>
                        <span className="mono">Break to</span>
                        <select value={optionIdx} onChange={(e) => setOptionIdx(+e.target.value)}>
                            {BREAK_OPTIONS.map((opt, i) => (
                                <option key={opt.label} value={i}>{opt.label}</option>
                            ))}
                        </select>
                    </label>
                    <button className="btn" onClick={() => setRan(true)}>Calculate</button>
                </div>

                {ran && (
                    <section className="screw-results">
                        {result.mode === "runoff" ? (
                            <>
                                <p className="screw-verdict">
                                    Everyone at <b>{result.cutRecord}</b> or better breaks — about{" "}
                                    <b>{result.cutTotal}</b> entries. A runoff gets that down to a clean{" "}
                                    {ROUND_NAMES[result.bracket]} bracket of <b>{result.bracket}</b> with the
                                    fewest debates possible: <b>{result.debates}</b> runoff{" "}
                                    {result.debates === 1 ? "debate" : "debates"} ({result.runoffTeams} entries),
                                    and the top <b>{result.byeTotal}</b> seeds get a bye.
                                </p>
                                <p className="screw-verdict">
                                    {result.byeBubble ? (
                                        <>
                                            The bye line lands inside <b>{result.byeBubble.record}</b>:{" "}
                                            <b>{result.byeBubble.byes}</b> of them skip the runoff and{" "}
                                            <b>{result.byeBubble.runoff}</b> debate it.{" "}
                                        </>
                                    ) : null}
                                    {result.nextRecord ? (
                                        <>
                                            The <b>{result.nextRecord.count}</b> entries at{" "}
                                            <b>{result.nextRecord.record}</b> miss — adding that record would push the
                                            break past the partial size.
                                        </>
                                    ) : null}
                                </p>
                            </>
                        ) : (
                            <p className="screw-verdict">
                                {result.fallback && (
                                    <>No whole record fits this partial break at this size, so it falls back to a
                                    clean {ROUND_NAMES[result.bracket]} bracket. </>
                                )}
                                {result.bubble ? (
                                    <>
                                        The bubble lands at <b>{result.bubble.record}</b>. About{" "}
                                        <b>{result.bubble.atRecord}</b> entries finish on that record for{" "}
                                        <b>{result.bubble.slots}</b> remaining slots — roughly{" "}
                                        <b>{result.bubble.screwed}</b> get screwed on speaks.
                                    </>
                                ) : (
                                    <>Every projected record clears the break at this size. No bubble.</>
                                )}
                            </p>
                        )}

                        <div className="screw-chart">
                            {result.distribution.map((d) => {
                                const segs = [
                                    d.bye > 0 && { key: "bye", cls: "is-bye", label: "bye", n: d.bye },
                                    d.clear > 0 && {
                                        key: "clear",
                                        cls: result.mode === "full" && d.out > 0 ? "is-bubble" : "is-clear",
                                        label: result.mode === "runoff" ? "runoff" : d.out > 0 ? "breaks" : "clears",
                                        n: d.clear,
                                    },
                                    d.out > 0 && {
                                        key: "out",
                                        cls: result.mode === "full" && d.clear > 0 ? "is-bubble is-miss" : "is-out",
                                        label: "misses",
                                        n: d.out,
                                    },
                                ].filter(Boolean);
                                return (
                                    <div className="screw-row" key={d.wins}>
                                        <span className="mono screw-record">{d.wins}-{d.losses}</span>
                                        <div className="screw-bar">
                                            <div className="screw-track">
                                                {segs.map((g) => {
                                                    const share = g.n / result.max;
                                                    return (
                                                        <span key={g.key} className={`screw-fill mono ${g.cls}`}
                                                              style={{ width: `${share * 100}%` }}
                                                              title={`${d.wins}-${d.losses} ${g.label}: ${fmt(g.n)} (${pct(g.n, entries)})`}>
                                                            {share >= 0.17 && <span className="screw-inline">{fmt(g.n)} · {pct(g.n, entries)}</span>}
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                            {segs.length > 1 && (
                                                <p className="mono screw-detail">
                                                    {segs.map((g, i) => (
                                                        <span key={g.key}>
                                                            {i > 0 && " · "}
                                                            <b>{fmt(g.n)}</b> {g.label} ({pct(g.n, entries)})
                                                        </span>
                                                    ))}
                                                </p>
                                            )}
                                        </div>
                                        <span className="mono screw-count">
                                            <b>{fmt(d.count)}</b> <span>{pct(d.count, entries)}</span>
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <ul className="legend mono">
                            {result.mode === "runoff" ? (
                                <>
                                    <li><i className="is-bye" /> Bye</li>
                                    <li><i className="is-clear" /> Runoff</li>
                                    <li><i className="is-out" /> Misses</li>
                                </>
                            ) : (
                                <>
                                    <li><i className="is-clear" /> Clears</li>
                                    <li><i className="is-bubble" /> Bubble</li>
                                    <li><i className="is-out" /> Misses</li>
                                </>
                            )}
                        </ul>
                    </section>
                )}
            </div>
        </div>
    );
}
