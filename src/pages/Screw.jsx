/**
 * Screw Calculator — estimates where the bubble falls at a tournament and how
 * many teams on the bubble record miss the break.
 *
 * The model is the same one the previous site used: assume each round is a coin
 * flip, so records follow a binomial distribution over the prelim rounds, then
 * fill break slots from the top record down. It is a rough instrument and the
 * page says so.
 *
 * Partial breaks (partial triples, doubles, octas, ...): a partial break of N
 * to a full bracket of B sends the top 2B - N seeds straight through with a
 * bye and puts the other 2(N - B) into the partial round. The calculator fills
 * byes from the top record down the same way it fills break slots, so it can
 * say how many entries on which record get the bye.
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

export default function Screw() {
    const [entries, setEntries] = useState(120);
    const [rounds, setRounds] = useState(6);
    const [optionIdx, setOptionIdx] = useState(2);
    const [ran, setRan] = useState(false);

    const result = useMemo(() => {
        const { n: breakSize, b: bracket } = BREAK_OPTIONS[optionIdx];
        const byeTotal = breakSize > bracket ? Math.max(0, 2 * bracket - breakSize) : 0;
        const isPartial = byeTotal > 0;

        const distribution = [];
        for (let wins = rounds; wins >= 0; wins--) {
            const prob = nCr(rounds, wins) / Math.pow(2, rounds);
            distribution.push({
                wins,
                losses: rounds - wins,
                count: Math.round(entries * prob * 10) / 10,
            });
        }

        let slotsLeft = breakSize;
        let byeLeft = byeTotal;
        let bubble = null;
        let byeBubble = null;
        for (const item of distribution) {
            const record = `${item.wins}-${item.losses}`;
            // Byes fill first, from the top record down.
            item.bye = Math.round(Math.min(byeLeft, slotsLeft, item.count) * 10) / 10;
            byeLeft -= item.bye;
            slotsLeft -= item.bye;
            if (item.bye > 0 && item.bye < item.count) {
                byeBubble = {
                    record,
                    byes: item.bye,
                    atRecord: item.count,
                    noBye: Math.round((item.count - item.bye) * 10) / 10,
                };
            }
            // Remaining break slots debate the partial round (or are a normal clear).
            const rest = Math.round((item.count - item.bye) * 10) / 10;
            if (slotsLeft >= rest) {
                item.clear = rest;
                item.out = 0;
                slotsLeft -= rest;
            } else {
                item.clear = Math.round(Math.max(slotsLeft, 0) * 10) / 10;
                item.out = Math.round((rest - item.clear) * 10) / 10;
                if (!bubble && item.out > 0) {
                    bubble = {
                        record,
                        slots: Math.round((item.bye + item.clear) * 10) / 10,
                        atRecord: item.count,
                        screwed: item.out,
                    };
                }
                slotsLeft = 0;
            }
        }

        const max = Math.max(...distribution.map((d) => d.count), 1);
        return { distribution, bubble, byeBubble, byeTotal, isPartial, bracket, max };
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
                        {result.isPartial && (
                            <p className="screw-verdict">
                                The top <b>{Math.round(result.byeTotal * 10) / 10}</b> seeds get a bye straight
                                into {ROUND_NAMES[result.bracket]}.{" "}
                                {result.byeBubble ? (
                                    <>
                                        The bye bubble lands at <b>{result.byeBubble.record}</b>: about{" "}
                                        <b>{result.byeBubble.byes}</b> of the <b>{result.byeBubble.atRecord}</b>{" "}
                                        entries on that record get one — the other <b>{result.byeBubble.noBye}</b>{" "}
                                        debate the partial round.
                                    </>
                                ) : (
                                    <>Every projected record down the list is fully covered by the byes.</>
                                )}
                            </p>
                        )}
                        <p className="screw-verdict">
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

                        <div className="screw-chart">
                            {result.distribution.map((d) => (
                                <div className="screw-row" key={d.wins}>
                                    <span className="mono screw-record">{d.wins}-{d.losses}</span>
                                    <div className="screw-track">
                                        {d.bye > 0 && (
                                            <span className="screw-fill is-bye"
                                                  style={{ width: `${(d.bye / result.max) * 100}%` }} />
                                        )}
                                        {d.clear > 0 && (
                                            <span className={`screw-fill ${d.out > 0 ? "is-bubble" : "is-clear"}`}
                                                  style={{ width: `${(d.clear / result.max) * 100}%` }} />
                                        )}
                                        {d.out > 0 && (
                                            <span className={`screw-fill ${d.clear > 0 || d.bye > 0 ? "is-bubble" : "is-out"}`}
                                                  style={{ width: `${(d.out / result.max) * 100}%` }} />
                                        )}
                                    </div>
                                    <span className="mono screw-count">{d.count}</span>
                                </div>
                            ))}
                        </div>

                        <ul className="legend mono">
                            {result.isPartial && <li><i className="is-bye" /> Bye</li>}
                            <li><i className="is-clear" /> Clears</li>
                            <li><i className="is-bubble" /> Bubble</li>
                            <li><i className="is-out" /> Misses</li>
                        </ul>
                    </section>
                )}
            </div>
        </div>
    );
}
