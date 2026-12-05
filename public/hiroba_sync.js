(async () => {
    // the YataiDON site this script was loaded from
    const app = new URL(
        ".",
        window.YATAIDON_HB_APP || document.currentScript.src,
    ).href;
    const appOrigin = new URL(app).origin;

    if (location.hostname !== "donderhiroba.jp") {
        alert("Open donderhiroba.jp, log in, then click the bookmark there.");
        return;
    }
    if (window.YATAIDON_HB_RUNNING) return;
    window.YATAIDON_HB_RUNNING = true;

    const box = document.createElement("div");
    box.style.cssText =
        "position:fixed;left:8px;right:8px;top:8px;z-index:2147483647;background:#1d1a17;color:#fff;" +
        "font:14px/1.5 sans-serif;padding:12px 14px;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.4)";
    const message = document.createElement("div");
    const buttons = document.createElement("div");
    buttons.style.cssText =
        "margin-top:8px;display:flex;gap:8px;flex-wrap:wrap";
    box.append(message, buttons);
    document.body.appendChild(box);

    const show = (text) => {
        message.textContent = "YataiDON: " + text;
    };
    const button = (label, onClick, primary) => {
        const element = document.createElement("button");
        element.type = "button";
        element.textContent = label;
        element.style.cssText =
            "padding:6px 14px;border:0;border-radius:4px;cursor:pointer;color:#fff;background:" +
            (primary ? "#05b367" : "#5f564a");
        element.onclick = onClick;
        buttons.appendChild(element);
        return element;
    };
    const close = () => {
        box.remove();
        window.YATAIDON_HB_RUNNING = false;
    };
    const end = (text) => {
        show(text);
        buttons.replaceChildren();
        button("Close", close);
    };

    let cancelled = false;
    button("Cancel", () => {
        cancelled = true;
    });

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const get = async (url, tries = 3) => {
        for (let attempt = 0; ; attempt++) {
            if (cancelled) throw new Error("cancelled");
            try {
                const response = await fetch(url, { credentials: "include" });
                if (response.url.includes("login"))
                    throw new Error("logged out");
                if (!response.ok) throw new Error("HTTP " + response.status);
                return new DOMParser().parseFromString(
                    await response.text(),
                    "text/html",
                );
            } catch (error) {
                if (
                    attempt >= tries ||
                    error.message === "logged out" ||
                    error.message === "cancelled"
                )
                    throw error;
                await sleep(2000 * 2 ** attempt);
            }
        }
    };
    const text = (element) => (element ? element.textContent.trim() : "");
    const number = (value) =>
        value == null || value === ""
            ? null
            : parseInt(String(value).replace(/[^\d-]/g, ""), 10);
    const imageNumber = (image, pattern) => {
        const found = image && (image.getAttribute("src") || "").match(pattern);
        return found ? parseInt(found[1], 10) : null;
    };

    let keep = () => {};
    try {
        show("reading your profile...");
        const top = await get("mypage_top.php");
        const page = (top.querySelector("#content") || top.body).textContent;
        const taikoNumber = (page.match(/太鼓番[：:]\s*(\d+)/) || [])[1] || "";
        const key = "yataidon_hb_" + (taikoNumber || "x");
        const saved = JSON.parse(localStorage.getItem(key) || "null") || {
            list: {},
            scores: {},
            recentTop: null,
        };
        keep = () => {
            try {
                localStorage.setItem(key, JSON.stringify(saved));
            } catch {
                // storage full: the next run reads again
            }
        };

        // every chart played, with its crown on the list page
        const list = {};
        for (let genre = 1; genre <= 8; genre++) {
            show(`reading the song list ${genre}/8...`);
            const doc = await get(`score_list.php?genre=${genre}`);
            for (const link of doc.querySelectorAll(
                'a[href*="score_detail.php"]',
            )) {
                const found = (link.getAttribute("href") || "").match(
                    /song_no=(\d+).*?level=(\d+)/,
                );
                if (!found) continue;
                const image = link.querySelector("img");
                const mark = image
                    ? (image.getAttribute("src") || "").replace(/^.*\//, "")
                    : "";
                // crown_button_<crown>_<badge>_640.png; "none" means not played
                if (!/^crown_button_(?!none)/.test(mark)) continue;
                const title = text(
                    link.closest(".contentBox")?.querySelector(".songName"),
                );
                list[`${found[1]}/${found[2]}`] = {
                    no: found[1],
                    level: found[2],
                    title,
                    mark,
                };
            }
            await sleep(150);
        }

        // the plays since the last run: their charts are read again (a better score can keep the same crown)
        const recentNames = new Set();
        let recentTop = saved.recentTop;
        const first = !Object.keys(saved.scores).length; // every chart is read anyway: only the newest play is noted
        for (let p = 1; p <= (first ? 1 : 30); p++) {
            show(`reading recent plays, page ${p}...`);
            const doc = await get(`history_recent_score.php?page=${p}`);
            const items = [...doc.querySelectorAll(".scoreUser")].map((u) => ({
                name: text(u.querySelector(".songNameTitleScore h2")),
                level: imageNumber(
                    u.querySelector(".levelIcon"),
                    /icon_course02_(\d+)_/,
                ),
                score: number(text(u.querySelector(".scoreScore"))),
            }));
            if (!items.length) break;
            if (p === 1) recentTop = JSON.stringify(items[0]);
            let reached = false;
            for (const item of items) {
                if (JSON.stringify(item) === saved.recentTop) {
                    reached = true;
                    break;
                }
                recentNames.add(item.name + "/" + item.level);
            }
            if (reached) break;
            await sleep(150);
        }

        const todo = Object.entries(list)
            .filter(([id, chart]) => {
                const old = saved.list[id];
                const have = saved.scores[chart.no]?.levels?.[chart.level];
                return (
                    !have ||
                    !old ||
                    old.mark !== chart.mark ||
                    recentNames.has(
                        saved.scores[chart.no].title + "/" + chart.level,
                    ) ||
                    recentNames.has(chart.title + "/" + chart.level)
                );
            })
            .map(([, chart]) => chart);

        let done = 0;
        const worker = async () => {
            while (todo.length && !cancelled) {
                const chart = todo.shift();
                try {
                    const doc = await get(
                        `score_detail.php?song_no=${chart.no}&level=${chart.level}`,
                    );
                    const count = (name) =>
                        number(
                            text(
                                doc.querySelector(
                                    `.scoreDetailTable .${name} span`,
                                ),
                            ),
                        );
                    const song = (saved.scores[chart.no] ||= {
                        title: "",
                        levels: {},
                    });
                    song.title =
                        text(doc.querySelector(".songNameTitleScore h2")) ||
                        chart.title ||
                        song.title;
                    song.levels[chart.level] = {
                        crown:
                            imageNumber(
                                doc.querySelector("img.crown"),
                                /crown_large_(\d+)_/,
                            ) || 0,
                        score: count("high_score"),
                        good: count("good_cnt"),
                        ok: count("ok_cnt"),
                        bad: count("ng_cnt"),
                        maxCombo: count("combo_cnt"),
                        roll: count("pound_cnt"),
                    };
                    saved.list[`${chart.no}/${chart.level}`] = chart;
                } catch (error) {
                    if (
                        error.message === "logged out" ||
                        error.message === "cancelled"
                    )
                        throw error;
                }
                done++;
                show(`reading scores ${done}/${done + todo.length}...`);
                if (done % 20 === 0) keep();
                await sleep(150);
            }
        };
        await Promise.all([worker(), worker(), worker()]);
        if (cancelled) throw new Error("cancelled");
        saved.recentTop = recentTop;
        keep();

        const total = Object.values(saved.scores).reduce(
            (sum, song) => sum + Object.keys(song.levels).length,
            0,
        );
        if (!total) {
            end("no scores found.");
            return;
        }

        // no taiko number: the import does not need it
        const data = { source: "donderhiroba", scores: saved.scores };
        let target = null;
        window.addEventListener("message", (event) => {
            if (event.source !== target || event.origin !== appOrigin) return;
            if (event.data?.type !== "yataidon-hiroba-ready") return;
            target.postMessage(
                { type: "yataidon-hiroba-data", data },
                appOrigin,
            );
            end("sent. Check the preview in the YataiDON tab.");
        });

        show(`read ${total} scores.`);
        buttons.replaceChildren();
        button(
            "Send to YataiDON",
            () => {
                // from a click, so the browser does not block the new tab
                target = window.open(
                    app + "user?tab=hiroba",
                    "yataidon_import",
                );
                if (!target)
                    show(
                        "the browser blocked the new tab. Allow pop-ups here, or copy the data instead.",
                    );
                else
                    show(
                        "waiting for the YataiDON tab (log in there if it asks)...",
                    );
            },
            true,
        );
        button("Copy data", async () => {
            try {
                await navigator.clipboard.writeText(JSON.stringify(data));
                show("copied. Paste it on the YataiDON import page.");
            } catch {
                show("could not copy to the clipboard.");
            }
        });
        button("Close", close);
    } catch (error) {
        keep();
        if (error.message === "cancelled")
            end("cancelled. What was read is kept for next time.");
        else if (error.message === "logged out")
            end(
                "log in to Donder Hiroba first, then click the bookmark again.",
            );
        else end("error: " + error.message);
    }
})();
