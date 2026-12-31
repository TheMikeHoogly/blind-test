"""Vrais touchers sur plusieurs téléphones, manche après manche, avec des stops au même moment : chaque toucher doit compter.

Usage : python3 tests/stress_phones.py <programme> [nombre de manches]   (pip install playwright)
"""

import glob, os, random, tempfile, subprocess, sys, time
from playwright.sync_api import sync_playwright

os.environ["BLINDTEST_STATS"] = tempfile.mkdtemp() + "/parties.json"
srv = subprocess.Popen([os.path.abspath(sys.argv[1]), "-no-open"], stdout=subprocess.DEVNULL)
time.sleep(1.2)
random.seed(3)
N = int(sys.argv[2]) if len(sys.argv) > 2 else 40
bad = []
taps = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(
            executable_path=next(iter(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome")), None),
            args=["--no-proxy-server"],
        )
        H = b.new_context(locale="fr-CH", viewport={"width": 1400, "height": 850}).new_page()
        H.goto("http://127.0.0.1:8777/")
        H.wait_for_selector("#phone-lobby .qr svg")
        url = "http://" + H.inner_text("#phone-lobby .qr-url")
        T = []
        for i, (n, y, l, k) in enumerate(
            (
                ("Ana", 1980, "mel", "iPhone SE"),
                ("Bob", 1985, "fac", "iPhone 13"),
                ("Cléo", 1990, "auto", "Pixel 5"),
                ("Dan", 1975, "moy", "iPhone SE"),
            )
        ):
            x = b.new_context(
                locale="fr-CH", **{a: v for a, v in p.devices[k].items() if a != "default_browser_type"}
            ).new_page()
            x.goto(url)
            x.fill("#f-name", n)
            x.fill("#f-d", "1")
            x.fill("#f-m", "1")
            x.fill("#f-y", str(y))
            x.click("#f-ok")
            x.click(f"[data-l={l}]")
            x.click("#f-ok")
            x.wait_for_selector("text=Tu es dans la partie")
            T.append(x)
        H.evaluate(
            """()=>{ previewResolve=async s=>({src:'deezer',id:1,uri:'x:'+s.id,name:s.title,artists:s.artist,album:'',img:'',dur:30000}); mPlay=async()=>{}; mPause=async()=>{}; phoneCount=async()=>{}; $('set-visu').value='none'; $('set-stop').value='lv'; $('set-n').value='%d'; $('set-kara').value='0'; }"""
            % N
        )
        H.click("#btn-start")
        for q in range(N):
            H.wait_for_function(
                "q=>GAME.log.length===q&&GAME.cur&&GAME.cur.armed&&GAME.cur.state==='listen'", arg=q, timeout=15000
            )
            rid = H.evaluate("GAME.cur.rid")
            [x.wait_for_function("r=>ST&&ST.r===r&&!!$('q-a')", arg=rid, timeout=8000) for x in T]
            s = H.evaluate("({a:GAME.cur.s.artist,t:GAME.cur.s.title})")
            for i, x in enumerate(T):
                L = [e.strip() for e in x.locator("#q-a button").all_inner_texts()]
                if s["a"] not in L:
                    bad.append((q, i, "absent", s["a"], L))
            order = random.sample(range(4), 4)
            want = {}
            steps = [(i, k) for i in order for k in random.sample(["y", "a", "t"], 3)]
            random.shuffle(steps)
            for i, k in steps:
                x = T[i]
                taps += 1
                r = x.evaluate(
                    """([k,a,t])=>{ if(!$('q-a')||SEL.lock) return null; const e=k==='y'?document.querySelector('.slot'):[...document.querySelectorAll(k==='a'?'#q-a button':'#q-t button')].find(b=>b.textContent===(k==='a'?a:t)); if(!e) return 'introuvable'; e.scrollIntoView({block:'center'}); const c=e.getBoundingClientRect(); const top=document.elementFromPoint(c.x+c.width/2,c.y+c.height/2); return [c.x+c.width/2,c.y+c.height/2,top===e||e.contains(top)]; }""",
                    [k, s["a"], s["t"]],
                )
                if r is None:
                    continue
                if r == "introuvable" or not r[2]:
                    bad.append((q, i, k, r))
                    continue
                x.touchscreen.tap(r[0], r[1])
                want.setdefault(i, {})[k] = 1
                if random.random() < 0.3:
                    time.sleep(random.random() * 0.5)
            time.sleep(1.3)
            st = H.evaluate(
                "({s:GAME.cur.state,r:GAME.cur.rid,tp:GAME.cur.tp.map(t=>[t.slot,t.artist,t.title,t.locked])})"
            )
            for i, w in want.items():
                t = st["tp"][i]
                for k, j in (("a", 1), ("t", 2)):
                    if k in w and t[j] != 0:
                        bad.append(
                            (
                                q,
                                i,
                                k,
                                "toucher perdu",
                                t,
                                T[i].evaluate("[SEL.a,SEL.ti,SEL.slot,SEL.lock,DIRTY,SENDING]"),
                                st["s"],
                            )
                        )
            if st["s"] == "listen":
                H.evaluate("goReveal()")
            H.evaluate(
                "(q=>{const f=()=>{ if(GAME.cur.state==='reveal'&&GAME.log.length===q) commitRound(); };setTimeout(f,300)})(%d)"
                % q
            )
        b.close()
finally:
    srv.terminate()
    srv.wait()
print(taps, "touchers,", len(bad), "problèmes")
[print(x) for x in bad[:25]]
