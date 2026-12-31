"""Parties simulées dans un vrai navigateur : 1 ordinateur + plusieurs téléphones.
Usage : python3 tests/test_game.py <programme> [dossier de captures]   (pip install playwright)

À lancer après chaque changement. Environ 5 minutes ; la dernière ligne doit être « TOUT EST BON ».
I18N_MISS=de relève en plus les textes sans traduction allemande (dans /tmp/i18n_manque.json)."""

import glob, json, os, re, subprocess, sys, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

STATS = "/tmp/bt_test_parties.json"
os.environ["BLINDTEST_STATS"] = STATS
os.environ["BLINDTEST_TESTMAC"] = "1"
KNOWN = "/tmp/profils.json"
if os.path.exists(KNOWN):
    os.remove(KNOWN)
if os.path.exists(STATS):
    os.remove(STATS)
BIN, OUT = os.path.abspath(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "captures"
OUT = os.path.abspath(OUT)
os.makedirs(OUT, exist_ok=True)
os.chdir(os.path.dirname(os.path.abspath(__file__)))
exe = next(iter(glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome")), None)
srv = None


def start():
    global srv
    srv = subprocess.Popen([BIN, "-no-open"], stdout=subprocess.DEVNULL)
    time.sleep(1.2)


def stop():
    srv.terminate()
    srv.wait()
    time.sleep(0.4)


fails = []
MISS = set() if os.environ.get("I18N_MISS") else None  # I18N_MISS=de : relève les textes sans traduction


def ok(name, cond, info=""):
    print(("  ok   " if cond else "  RATÉ ") + name, info)
    cond or fails.append(name)


op = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def http(u, d=None, h={}):
    try:
        return op.open(
            urllib.request.Request(u, data=json.dumps(d).encode() if d is not None else None, headers=h), timeout=4
        ).status
    except urllib.error.HTTPError as e:
        return e.code


start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=exe, args=["--no-proxy-server", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]
    )
    errs = []

    def page(tag, **k):
        c = b.new_context(**{"locale": "fr-CH", **k})
        if MISS is not None:
            c.add_init_script(
                "if(!localStorage.bt_lang)localStorage.bt_lang='%s';window.__I18N_MISS=s=>console.debug('I18N§'+s)"
                % os.environ["I18N_MISS"]
            )
        x = c.new_page()
        x.on("pageerror", lambda e: errs.append(tag + " " + str(e)[:250]))
        if MISS is not None:
            x.on("console", lambda m: MISS.add(m.text[5:]) if m.text.startswith("I18N§") else None)
        return x

    shot = lambda x, n, **k: x.screenshot(path=f"{OUT}/{n}.png", **k)
    H = page("PC", viewport={"width": 1600, "height": 900})
    H.goto("http://127.0.0.1:8777/")
    H.wait_for_selector("#phone-lobby .qr svg")
    url = "http://" + H.inner_text("#phone-lobby .qr-url")
    base = url[:-2]

    def phone(name, y, lev=None, genre=None, kind="iPhone 13", moves=()):
        x = page(name, **{k: v for k, v in p.devices[kind].items() if k != "default_browser_type"})
        x.goto(url)
        x.fill("#f-name", name)
        x.fill("#f-d", "12")
        x.fill("#f-m", "5")
        x.fill("#f-y", str(y))
        if name == "Max":
            shot(x, "tel_profil", full_page=True)
        x.click("#f-ok")
        x.wait_for_selector("text=Ton parcours musical")
        for k, (yr, c) in enumerate(moves):
            x.click("#f-add")
            x.locator(".stp input").nth(k).fill(str(yr))
            x.locator(".stp select").nth(k + 1).select_option(c)
        if genre:
            x.click(f"[data-g={genre}]")
        if lev:
            x.click(f"[data-l={lev}]")
        if name == "Max":
            shot(x, "tel_parcours", full_page=True)
        x.click("#f-ok" if (lev or genre or moves) else "#f-later")
        x.wait_for_selector("text=Tu es dans la partie")
        return x

    M, F, B, L = (
        phone("Max", 1982, lev="moy", genre="rock", moves=[(1990, "BO"), (2001, "CH-D")]),
        phone("Lou", 1986, genre="chanson"),
        phone("Paul", 1975, "mel"),
        phone("Léa", 2011, "dec", kind="iPhone SE"),
    )
    time.sleep(4.8)
    M.click("[data-e='0']")
    time.sleep(0.5)
    ok("réaction emoji visible sur le grand écran", "👏" in H.inner_text("#emos") and "Max" in H.inner_text("#emos"))
    shot(H, "pc_salon")
    shot(H, "pc_salon_complet", full_page=True)
    shot(M, "tel_salon")
    H.evaluate(
        """()=>{ previewResolve=async s=>({src:'deezer',id:1,uri:'x:'+s.id,name:s.title,artists:s.artist,album:'',img:'',dur:30000}); mPlay=async()=>{}; mPause=async()=>{};
      lyricsFetch=async()=>({synced:'[00:01.00]une ligne de test ici\\n[00:05.00]encore une autre ligne ici'}); }"""
    )
    ok(
        "parcours transmis avec les bonnes périodes",
        H.evaluate("GAME===null&&netPlayers()[0].res.map(r=>[r.c,r.from,r.to])")
        == [["CH-R", 1982, 1990], ["BO", 1990, 2001], ["CH-D", 2001, None]],
        H.evaluate("netPlayers()[0].res"),
    )
    ES = """res=>{const P=netPlayers().slice(0,2); if(res) P.forEach(p=>{p.res=res;p.langs=null}); else P.forEach(p=>{p.res=[{c:'CH-R',from:p.birth,to:null}];p.langs=null}); P.forEach(p=>p.genres=[]); const st=settings(); return simulateGame(P,allSongs(),30,st.fair,st.mode,st.herit,st.lang).picks.filter(x=>x.s.lang==='es').length}"""
    a, z = H.evaluate(ES, None), H.evaluate(ES, [{"c": "BO", "from": 1982, "to": None}])
    ok("le lieu change le choix des chansons (espagnol sur 30)", z >= a + 8, f"Suisse romande {a}, Bolivie {z}")
    F.click("#b-path")
    F.click("#f-add")
    F.fill(".stp input", "1950")
    F.click("#f-ok")
    ok("année impossible refusée", "Étape 2" in F.inner_text("#f-err"))
    F.click("#f-later")
    ok("effet montré au joueur", "sans doute" in M.inner_text("#app"))
    F.click("[data-lv=mel]")
    time.sleep(0.5)
    ok("niveau changé au salon", H.evaluate("netPlayers()[1].level") == "mel")
    F.click("[data-lv=auto]")
    time.sleep(0.5)
    H.select_option("#set-stop", "0")
    H.fill("#set-n", "9")
    (
        H.select_option("#set-visusrc", "sim")
        if H.is_visible("#set-visusrc")
        else H.evaluate("$('set-visusrc').value='sim'")
    )
    H.click("#btn-start")
    time.sleep(1.1)
    shot(H, "pc_321")
    M.wait_for_selector("#stop")
    time.sleep(1.2)
    right = lambda i: H.evaluate(
        "i=>{const c=GAME.cur,s=c.s;let k=0;const cs=sortedCards(i);while(k<cs.length&&cs[k].year<s.year)k++;return {k,a:c.tp[i].pa.indexOf(0),t:c.tp[i].pt.indexOf(0),artist:s.artist,title:s.title,year:s.year}}",
        i,
    )

    def easy(x, i, slot=True, a=True, t=True, stop=True):
        g = right(i)
        n = x.locator(".slot").count()
        x.click(f'.slot[data-k="{g["k"] if slot else (g["k"] + 1) % n}"]')
        m = x.locator("[data-o=a]").count()
        x.click(f'[data-o=a][data-j="{g["a"] if a else (g["a"] + 1) % m}"]')
        x.click(f'[data-o=ti][data-j="{g["t"] if t else (g["t"] + 1) % m}"]')
        if stop:
            x.click("#stop:not([disabled])")

    reveal = lambda: H.wait_for_function("GAME.cur.state==='reveal'", timeout=12000)
    res = lambda: H.evaluate("GAME.cur.tres.map(r=>[r.core,r.pts,!!r.fail])")

    def nxt():
        n = H.evaluate("GAME.log.length")
        time.sleep(1.4)
        for x in (M, F, B):
            x.click("#b-next") if x.locator("#b-next:not([disabled])").count() else None
        H.wait_for_function(
            "n=>GAME.log.length>n&&(GAME.over||GAME.cur.armed&&GAME.cur.state==='listen')", arg=n, timeout=9000
        )
        time.sleep(0.4)

    ok(
        "3, 4, 6, 8 propositions selon le niveau (Auto à 40 ans : 4)",
        [x.locator("[data-o=a]").count() for x in (L, F, M, B)] == [3, 4, 6, 8]
        and [x.locator("[data-o=ti]").count() for x in (L, F, M, B)] == [3, 4, 6, 8],
    )
    ok(
        "propositions toutes différentes, la bonne présente",
        H.evaluate(
            "GAME.cur.tp.every(t=>[t.pa,t.pt].every((a,k)=>a.includes(0)&&new Set(a.map(j=>normBase((k?GAME.cur.opts.titles:GAME.cur.opts.artists)[j]))).size===a.length))"
        ),
    )
    ok(
        "les leurres se ressemblent plus en Mélomane",
        H.evaluate(
            """()=>{ const Y=new Map(allSongs().map(x=>[x.title,x.year])); const d={dec:[],mel:[]}; allSongs().slice(0,300).filter((x,i)=>i%10===0).forEach(s=>{ const R=lvRank(s); ['dec','mel'].forEach(l=>lvPick(R.titles,l).forEach(t=>d[l].push(Math.abs(Y.get(t)-s.year)))); }); const m=a=>a.reduce((x,y)=>x+y,0)/a.length; window.DD=[m(d.dec),m(d.mel)]; return m(d.mel)*2<m(d.dec); }"""
        ),
        H.evaluate("DD.map(x=>x.toFixed(1)+' ans')"),
    )
    ok("réglages de langue appliqués à la partie", bool(H.evaluate("GAME.bal.langT")))
    MIX = """()=>{ const S=allSongs(), G=[[1955],[1984],[1986],[1990],[2018],[1980,'PL']].map(([b,c])=>({name:'x',birth:b,genres:[],res:[{c:c||'CH-R',from:b,to:null}]})), an=analyzeGroup(G,S,20,.55,'auto',.1,.7), pool=buildPool(an,.55).pool; let played=[], fr=0, old=0, kid=0, n=0;
      for(let k=0;k<6;k++){ const st=newBalanceState(6,new Map(played.map((x,i)=>[x,(i+1)/played.length])),.1,an.langT); for(let q=0;q<20;q++){ const x=pickNext(pool,st,{}); commitPick(st,x); n++; fr+=x.s.lang==='fr'; old+=x.s.year<2010; kid+=x.s.year>=2020; } played.push(...st.used); } return [fr/n,old/n,kid/n].map(v=>Math.round(v*100)); }"""
    mx = H.evaluate(MIX)
    ok(
        "groupe romand + enfant + invité étranger, 6 parties : français, anciennes, récentes",
        mx[0] >= 45 and mx[1] >= 45 and mx[2] >= 5,
        mx,
    )
    H.click("#btn-lang")
    ok(
        "bouton langue en pleine partie : 90 %, mémorisé",
        H.evaluate("GAME.st.lang===.9&&$('set-lang').value==='0.9'&&(GAME.bal.langT.en||0)<=.11&&settings().lang===.9")
        and "90" in H.inner_text("#btn-lang"),
        H.evaluate("GAME.bal.langT"),
    )
    [H.click("#btn-lang") for _ in range(3)]
    ok("retour à 70 %", H.evaluate("GAME.st.lang===.7&&settings().lang===.7"))
    # 1. stop parfait, choix partiels des autres comptés
    g = right(1)
    F.click(f'.slot[data-k="{g["k"]}"]')
    g = right(2)
    B.click(f'[data-o=a][data-j="{g["a"]}"]')
    time.sleep(0.3)
    shot(H, "pc_manche")
    shot(M, "tel_console")
    shot(B, "tel_8", full_page=True)
    shot(L, "tel_se")
    print(
        "       hauteur console 8 propositions :",
        B.evaluate("document.documentElement.scrollHeight"),
        "pour",
        B.evaluate("innerHeight"),
    )
    easy(M, 0)
    H.wait_for_selector("#splash:not(.hidden)")
    time.sleep(0.3)
    shot(H, "pc_stop")
    reveal()
    M.wait_for_selector(".song")
    time.sleep(1.6)
    shot(H, "pc_revelation")
    shot(M, "tel_resultat", full_page=True)
    r = res()
    ok("stop parfait : +2", r[0] == [3, 5, False], r)
    ok("les choix des autres comptent", r[1][1] >= 1 and r[2][1] >= 1)
    ok(
        "score à jour sur le téléphone",
        M.locator(".rank .me b").inner_text() == "5",
        M.locator(".rank .me").inner_text(),
    )
    ok("niveau bloqué : plus de choix sur l'écran de résultat", B.locator("[data-lv]").count() == 0)
    B.click("#b-me")
    time.sleep(0.3)
    shot(B, "tel_profil_partie", full_page=True)
    B.evaluate("showPath()")
    ok(
        "niveau bloqué dans le profil",
        B.locator("#f-lev button:not([disabled])").count() == 0 and "Bloqué pendant la partie" in B.inner_text("#app"),
    )
    B.evaluate("(async()=>{ME.p.level='dec';await join();FORM=null;draw(true)})()")
    time.sleep(0.6)
    nxt()
    ok(
        "même un téléphone trafiqué garde le niveau du début",
        B.locator("[data-o=a]").count() == 8,
        B.locator("[data-o=a]").count(),
    )
    ok("« suite » à la majorité des téléphones", H.evaluate("GAME.log.length") == 1)
    # 2. stop au hasard : pénalité
    F.click(".slot")
    F.reload()
    F.wait_for_selector("#stop")
    ok("choix gardés après rechargement", F.locator(".slot.sel").count() == 1)
    easy(M, 0, False, False, True)
    reveal()
    M.wait_for_selector(".song")
    time.sleep(0.5)
    r = res()
    ok("stop raté : 0 point et −2", r[0] == [1, -2, True], r)
    shot(M, "tel_rate", full_page=True)
    ok(
        "le joueur voit ce qu'il avait choisi",
        H.evaluate("esc(GAME.cur.opts.artists[GAME.cur.tp[0].artist])") in M.inner_html("#app")
        and H.evaluate("GAME.cur.tp[0].artist") > 0,
    )
    # 3. arrivée en cours de partie ; toute la table écrit, avec indices
    T = page("Tom", **{k: v for k, v in p.devices["Pixel 5"].items() if k != "default_browser_type"})
    T.goto(url)
    T.fill("#f-name", "Max")
    T.fill("#f-d", "1")
    T.fill("#f-m", "1")
    T.fill("#f-y", "1950")
    T.click("#f-ok")
    T.click("#f-later")
    T.wait_for_selector("text=prochaine chanson")
    H.evaluate("GAME.st.input='write'")
    nxt()
    T.wait_for_selector("#stop")
    ok("retardataire intégré, prénom unique", H.evaluate("GAME.players.map(p=>p.name)")[-1] == "Max 2")
    ok("Auto : plus facile après deux ratés", H.evaluate("GAME.cur.tp[1].n") < 4, H.evaluate("GAME.cur.tp[1].n"))
    ok(
        "tout le monde écrit",
        all(x.locator("#t-at").count() == 1 and x.locator("[data-o]").count() == 0 for x in (M, F, B, L)),
    )
    ok(
        "la réponse n'est pas envoyée aux téléphones",
        not H.evaluate(
            "GAME.players.some(p=>{const s=JSON.stringify(phoneState(NET.players.get(p.id)));return s.includes(GAME.cur.s.artist)||s.includes(GAME.cur.s.title)})"
        ),
    )
    ok(
        "indices selon le niveau",
        H.evaluate('LVK.map(l=>lvHint("L\'été indien (live)",l))')
        == ["L'···  I·····", "L'···  ······", "·'···  ······", ""],
        H.evaluate('LVK.map(l=>lvHint("L\'été indien (live)",l))'),
    )
    g = right(3)
    L.click(f'.slot[data-k="{g["k"]}"]')
    L.fill("#t-at", g["artist"].lower())
    L.fill("#t-tt", g["title"])
    time.sleep(0.3)
    shot(L, "tel_ecrit")
    L.click("#stop")
    reveal()
    x = H.evaluate("(r=>[r.core,r.val,r.bonus])(GAME.cur.tres[3])")
    ok("écrit : une bonne réponse vaut 1 point", x == [3, 3, 2], x)
    # 4. délai après le stop : selon ce qui reste à trouver, jamais avant 15 s de musique
    H.evaluate("GAME.st.input='tap';GAME.st.stop='lv'")
    nxt()
    easy(M, 0)
    L.wait_for_selector("text=encore le temps de finir")
    time.sleep(0.3)
    shot(H, "pc_delai")
    shot(L, "tel_delai")
    g4 = H.evaluate("({g:GAME.cur.g,st:(GAME.cur.stopAt-GAME.cur.armAt)/1000,n:GAME.players.map(p=>p.name)})")
    ok(
        "stop très rapide : tous ont au moins 15 s de musique, Mélomane compris",
        all(g4["st"] + x >= 14.4 for x in g4["g"][1:]) and max(g4["g"]) <= 18,
        g4,
    )
    ok(
        "les autres jouent encore",
        all(x.locator("#stop").count() == 1 for x in (F, B, L)) and H.evaluate("GAME.cur.state") == "listen",
    )
    H.evaluate("onSongEnd()")
    time.sleep(0.3)
    ok("fin de la musique : le délai va jusqu'au bout", H.evaluate("GAME.cur.state") == "listen")
    H.evaluate("NET.players.get(GAME.players[4].id).online=false")
    t0 = time.time()
    g = right(3)
    L.click(f'.slot[data-k="{g["k"]}"]')
    L.click(f'[data-o=a][data-j="{g["a"]}"]')
    time.sleep(0.3)
    ok("on peut finir sans tout savoir", "Je m'arrête là" in L.inner_text("#stop"), L.inner_text("#stop"))
    L.click("#stop")
    F.click("#stop")
    time.sleep(0.5)
    ok(
        "on attend encore le dernier",
        H.evaluate("GAME.cur.state") == "listen" and "Réponse envoyée" in L.inner_text("#stop"),
    )
    B.click("#stop")
    reveal()
    d = time.time() - t0
    ok(
        "tous ont fini : pas d'attente inutile, réponses partielles comptées",
        d < 6 and H.evaluate("GAME.cur.tres[3].core") >= 2 and H.evaluate("GAME.cur.tres[3].fail!==true"),
        [round(d, 1), H.evaluate("GAME.cur.tres[3].core")],
    )
    H.evaluate("GAME.st.stop='0';NET.players.get(GAME.players[4].id).online=true")
    ok(
        "délai : plus il reste à trouver, plus on a de temps ; rythme personnel ajouté",
        H.evaluate(
            """()=>{ const s=GAME.st.stop; GAME.st.stop='lv'; const c={write:false,armAt:Date.now()-60000}, P=GAME.players[0], a=lvAuto(P), o=a.sl, G=(n,m,sl)=>{ a.sl=sl; return lvGrace({n,slot:m>0?null:1,artist:m>1?null:1,title:m>2?null:1},P,c); }; const r=[G(8,1,0),G(2,3,0),G(8,3,0),G(8,3,6)]; a.sl=o; GAME.st.stop=s; window.DG=r; return r[0]<r[1]&&r[1]<r[2]&&r[2]<r[3]&&r[0]>=5&&r[3]<=18; }"""
        ),
        H.evaluate("DG"),
    )
    ok(
        "Auto : le dernier du classement n'a jamais plus de 4 propositions ; qui trouve tout en a 8",
        H.evaluate(
            """()=>{ const K=GAME; GAME={players:[1,2,3,4,5,6].map(i=>({name:'S'+i,birth:1980,level:'auto'})),scores:[0,0,0,0,0,0],log:[],st:{stop:'lv'},over:false}; const L0=NET.lobby; NET.lobby=false;
      for(let s=0;s<12;s++){ const c={write:false,first:-1,tp:GAME.players.map(p=>({n:lvCount(p)})),tres:GAME.players.map((p,i)=>({artistOk:i>0,titleOk:i>0,pts:i===5?0:3}))}; lvAfter(c); GAME.scores=GAME.scores.map((x,i)=>x+c.tres[i].pts); GAME.log.push(1); }
      const n=GAME.players.map(lvCount); GAME=K; NET.lobby=L0; window.DN=n; return n[5]<=4&&n[1]===8&&n[0]===3; }"""
        ),
        H.evaluate("DN"),
    )
    # 4 ter-0. stopper est volontaire ; si tous ont répondu, on révèle sans stop
    nxt()
    H.evaluate("NET.players.get(GAME.players[4].id).online=false")
    easy(M, 0, a=False, stop=False)
    time.sleep(1.6)
    ok(
        "tout rempli : pas de stop automatique",
        H.evaluate("GAME.cur.lockN") == 0 and "Je suis sûr" in M.inner_text("#stop"),
        M.inner_text("#stop"),
    )
    shot(M, "tel_pari")
    for q, y in ((1, F), (2, B), (3, L)):
        easy(y, q, stop=False)
    t0 = time.time()
    reveal()
    r = res()
    ok(
        "tous ont répondu : révélé après 4 s, sans bonus ni malus",
        2.5 < time.time() - t0 < 7
        and r[0] == [2, 2, False]
        and r[1] == [3, 3, False]
        and "personne n'a osé" in H.inner_text("#rv-verdict"),
        [round(time.time() - t0, 1), r],
    )
    H.evaluate("GAME.st.stop='lv'")
    nxt()
    easy(F, 1, stop=False)
    easy(M, 0, t=False)
    H.wait_for_function("GAME.cur.tp[1].locked", timeout=5000)
    ok("un autre stoppe : une réponse déjà complète part toute seule", True)
    [x.click("#stop") for x in (B, L)]
    H.evaluate("phoneTryEnd(GAME.cur)")
    reveal()
    r = res()
    M.wait_for_selector(".song")
    ok("stop avec une faute : −1", r[0] == [2, 1, True] and "une faute" in M.inner_text("#app"), r)
    shot(M, "tel_une_faute")
    H.evaluate("GAME.st.stop='0';NET.players.get(GAME.players[4].id).online=true")
    # 4 bis. pause : tout s'arrête, puis reprend où on en était
    nxt()
    H.evaluate("GAME.st.stop='lv'")
    F.wait_for_selector(".slot")
    H.click("#btn-play")
    F.wait_for_selector("text=tes choix sont gardés")
    a0 = H.evaluate("GAME.cur.elapsed")
    time.sleep(2.2)
    a1 = H.evaluate("GAME.cur.elapsed")
    shot(F, "tel_pause")
    H.click("#btn-play")
    F.wait_for_selector(".slot")
    ok("pause pendant l'écoute : le temps s'arrête, les téléphones aussi", a1 - a0 < 50, [a0, a1])
    F.click(".slot")
    time.sleep(0.3)
    easy(M, 0)
    F.wait_for_selector("text=encore le temps de finir")
    time.sleep(0.5)
    H.click("#btn-play")
    time.sleep(0.3)
    c0 = H.evaluate("[CD_END-nowP(GAME.cur),$('g-count').textContent]")
    time.sleep(3)
    c1 = H.evaluate("[CD_END-nowP(GAME.cur),$('g-count').textContent]")
    ok(
        "pause pendant le délai après un stop : le compte à rebours est figé",
        c0 == c1 and H.evaluate("GAME.cur.state") == "listen" and "Pause" in F.inner_text("#app"),
        [c0, c1, H.inner_text("#btn-play")],
    )
    H.click("#btn-play")
    F.wait_for_selector(".slot.sel")
    time.sleep(1.2)
    c2 = H.evaluate("[CD_END-Date.now(),GAME.cur.tp[1].slot!=null]")
    ok("reprise : le délai continue d'où il était, choix gardés", 0 < c0[0] - c2[0] < 2500 and c2[1], [c0, c2])
    F.click("#stop")
    B.click("#stop")
    L.click("#stop")
    H.evaluate("NET.players.get(GAME.players[4].id).online=false")
    H.evaluate("phoneTryEnd(GAME.cur)")
    reveal()
    H.evaluate("NET.players.get(GAME.players[4].id).online=true;GAME.st.stop='0'")
    # 4 ter. téléphone resté sur l'ancienne chanson
    F.evaluate("(()=>{const o=ES.onmessage;ES.onmessage=null;window.OLDR=ST.r})()")
    nxt()
    time.sleep(0.6)
    st0 = F.evaluate("ST.r===OLDR")
    F.evaluate(
        "(()=>{ST.phase='listen';SEL={r:OLDR,slot:0,a:null,ti:null,at:'',tt:'',lock:false};DIRTY=true;flush()})()"
    )
    F.wait_for_function("ST.r!==OLDR", timeout=5000)
    ok(
        "écran périmé : un toucher suffit à revenir à la bonne chanson",
        st0 and F.evaluate("ST.r") == H.evaluate("GAME.cur.rid") and F.locator(".slot").count() > 0,
    )
    # 5. dernière chanson doublée ; un joueur part
    F.click("#b-me")
    F.on("dialog", lambda d: d.accept())
    F.click("#f-leave")
    F.wait_for_selector("text=Tu as quitté")
    time.sleep(1.2)
    n = H.evaluate("GAME.log.length")
    H.click("#btn-next")
    H.wait_for_function("n=>GAME.log.length>n&&GAME.cur.armed&&GAME.cur.state==='listen'", arg=n)
    ok("départ pris en compte", "Lou" not in H.evaluate("GAME.players.map(p=>p.name)"))
    ok("dernière chanson doublée", H.evaluate("GAME.cur.dbl"))
    time.sleep(0.5)
    shot(H, "pc_double")
    shot(M, "tel_double")
    easy(M, 0)
    reveal()
    ok("points doublés", res()[0][1] == 10 * H.evaluate("GAME.hcap[0]"), res()[0])
    time.sleep(1.4)
    H.click("#btn-next")
    M.wait_for_selector("text=prochaine partie")
    time.sleep(2.2)
    shot(H, "pc_podium")
    shot(M, "tel_fin", full_page=True)
    G = json.load(open(STATS))
    ok(
        "partie enregistrée",
        len(G) == 1
        and len(G[0]["songs"]) == 9
        and [p["name"] for p in G[0]["players"]] == ["Max", "Paul", "Léa", "Max"],
        [(p["name"], p["score"], p["pos"]) for p in G[0]["players"]],
    )
    ok(
        "statistiques détaillées : propositions, temps, délai, stop, niveau estimé",
        all(len(s["d"]) == 4 and "st" in s for s in G[0]["songs"])
        and any(s["st"] and s["d"][0] and s["d"][0][0] for s in G[0]["songs"])
        and all(0 < q["k"] < 1 and 0 <= q["sl"] <= 6 for q in G[0]["players"]),
        [G[0]["songs"][3]["st"], G[0]["songs"][3]["d"]],
    )
    dw = G[0]["songs"][1]["d"][0]
    ok(
        "mauvaise réponse : choix et propositions enregistrés, la bonne en fait partie",
        len(dw) == 10 and dw[6] != G[0]["songs"][1]["a"] and G[0]["songs"][1]["a"] in dw[8] and dw[6] in dw[8],
        dw,
    )
    vd = H.evaluate(
        "(()=>{ const c={write:false,opts:{artists:['Bon','B'],titles:['Oui','C']},tp:[{n:2,pa:[1,0],pt:[0,1],artist:null,title:0}]}; return [statDetail(c,0,[1,0,1]).length,statDetail(c,0,[1,0,1])[6],statDetail(c,0,[1,1,1]).length]; })()"
    )
    ok("réponse laissée vide : la liste vue est enregistrée aussi", vd == [10, None, 6], vd)
    ok(
        "fin de partie : le niveau se choisit de nouveau",
        M.locator("[data-lv]").count() == 5 or M.locator("[data-lv]").count(),
        M.locator("[data-lv]").count(),
    )
    ok(
        "bilan de fin et stats sur le téléphone",
        "Première partie" in H.inner_text("#end-stats") and "1 victoire" in M.inner_text("#sc"),
    )
    H.click("#btn-again")
    M.wait_for_selector("#stop", timeout=9000)
    ok("revanche", H.evaluate("GAME.players.length") == 4)
    H.evaluate("GAME.maxSongs=5")
    # 5 bis. karaoké et défi sur les téléphones, puis enchaînement sans bouton
    H.evaluate(
        """()=>{ let T0=performance.now(); PV.el={get currentTime(){return (performance.now()-T0)/1000}, set currentTime(v){}, duration:30, paused:false, ended:false, src:'x', pause(){}, play:async()=>{}, volume:1}; mPlay=async()=>{T0=performance.now()};
      lyricsFetch=async()=>({synced:[...Array(12)].map((_,i)=>`[00:${String(i*3).padStart(2,'0')}.00]ligne ${i} avec des mots secrets${i}`).join('\\n')}); localStorage.removeItem('bt_lyroff'); GAME.st.stop='0'; }"""
    )
    H.evaluate("goReveal()")
    time.sleep(1.5)
    H.click("#btn-next")
    H.wait_for_function("GAME.log.length===1&&GAME.cur.armed&&GAME.cur.state==='listen'")
    easy(M, 0)
    reveal()
    M.wait_for_selector("[data-kl]", timeout=9000)
    ok("paroles lisibles sur le téléphone, bouton présent en mode Sing", M.locator("#b-next").count() == 1)
    now = int(H.evaluate("PV.el.currentTime") / 3)
    M.click(f'[data-kl="{now}"]')
    B.wait_for_selector(".kc")
    time.sleep(0.5)
    d = H.evaluate("karaFindIdx(karaClock())")
    ok("un téléphone cale les paroles pour tous", B.inner_text(".kc").startswith(f"ligne {d} "), B.inner_text(".kc"))
    shot(M, "tel_karaoke")
    time.sleep(1)
    ok(
        "défi des paroles : désactivé par défaut",
        H.evaluate("K.defiDone&&!K.defi&&!GAME.st.defi")
        and M.locator("#kd-in").count() == 0
        and "OFF" in H.inner_text("#btn-defi"),
    )
    H.evaluate(
        "PV.el={...PV.el,duration:30,paused:false,ended:false};(()=>{const T=performance.now()-3000;Object.defineProperty(PV.el,'currentTime',{get:()=>(performance.now()-T)/1000,set(){}})})();karaSyncTo(1)"
    )
    H.click("#btn-defi")
    M.wait_for_selector("#kd-in", timeout=20000)
    H.click("#btn-defi")
    time.sleep(0.7)
    ok(
        "défi coupé en pleine question : la question disparaît",
        M.locator("#kd-in").count() == 0 and H.evaluate("!K.defi"),
    )
    H.click("#btn-defi")
    ok("réglage mémorisé", H.evaluate("settings().defi===true&&$('set-defi').value==='1'"))
    M.wait_for_selector("#kd-in", timeout=20000)
    a = H.evaluate("K.defi.answer")
    ok(
        "réponse du défi non envoyée",
        a not in H.evaluate("JSON.stringify(phoneState(NET.players.get(GAME.players[0].id)))"),
        a,
    )
    s0 = H.evaluate("GAME.scores.slice()")
    M.locator("#kd-in").press_sequentially(a, delay=15)
    B.fill("#kd-in", "n'importe quoi")
    time.sleep(0.5)
    shot(M, "tel_defi")
    shot(H, "pc_defi")
    M.wait_for_selector("text=Bravo", timeout=20000)
    B.wait_for_selector("text=Raté")
    s1 = H.evaluate("GAME.scores")
    ok("défi : +1 à ceux qui ont trouvé", s1[0] == s0[0] + 1 and s1[1:] == s0[1:], [s0, s1])
    shot(M, "tel_defi_ok")
    H.wait_for_function("GAME.log.length===2&&GAME.cur.armed&&GAME.cur.state==='listen'", timeout=40000)
    ok("fin de l'extrait : on enchaîne même en mode Sing", True)
    H.click("#btn-sing")
    easy(M, 0)
    reveal()
    M.wait_for_selector("text=Chanson suivante dans")
    ok("sans Sing : « Prêt » et compte à rebours", M.locator("#b-next").count() == 1)
    time.sleep(0.6)
    shot(M, "tel_suite")
    H.wait_for_function("GAME.log.length===3&&GAME.cur.armed&&GAME.cur.state==='listen'", timeout=20000)
    ok("la suite arrive toute seule", True)
    H.evaluate("GAME.st.auto=20")
    easy(M, 0)
    reveal()
    time.sleep(1.5)
    t0 = time.time()
    [x.click("#b-next") for x in (M, B, L)]
    H.wait_for_function("GAME.log.length===4&&GAME.cur.armed&&GAME.cur.state==='listen'", timeout=9000)
    ok("tous prêts : on n'attend pas", time.time() - t0 < 6, round(time.time() - t0, 1))
    H.evaluate("GAME.st.auto=10")
    easy(M, 0)
    reveal()
    M.wait_for_selector("text=Le podium dans")
    ok("dernière chanson : pas de bouton", M.locator("#b-next").count() == 0)
    shot(M, "tel_derniere")
    M.wait_for_selector("text=prochaine partie", timeout=20000)
    ok("le podium vient tout seul", True)
    ok(
        "bilan de deux parties du même groupe",
        "2 parties ensemble" in H.inner_text("#end-stats"),
        H.inner_text("#end-stats")[:60],
    )
    shot(H, "pc_podium2", full_page=True)
    H.click("#btn-again")
    M.wait_for_selector("#stop", timeout=9000)
    H.click("#btn-sing")
    # 6. serveur redémarré en pleine manche
    import shutil, tempfile

    d2 = tempfile.mkdtemp()
    shutil.copy(BIN, d2 + "/bt")
    shutil.copytree("../server/web", d2 + "/web")
    open(d2 + "/web/phone.html", "a").write("<!-- nouvelle version -->")
    v1 = M.evaluate("BTV")
    M.evaluate("window.OLD=1")
    H.evaluate("window.OLD=1")
    M.click(".slot")
    time.sleep(0.4)
    stop()
    BIN = d2 + "/bt"
    M.wait_for_selector("#net:not(.hidden)")
    start()
    H.wait_for_function("GAME.players.every(p=>NET.players.has(p.id)&&NET.players.get(p.id).online)", timeout=30000)
    time.sleep(2.5)
    ok(
        "programme changé : le téléphone recharge sa page tout seul et garde ses choix",
        M.evaluate("!window.OLD&&BTV") != v1 and M.evaluate("!window.OLD") and M.locator(".slot.sel").count() == 1,
        [v1, M.evaluate("BTV")],
    )
    ok("l'ordinateur ne recharge pas en pleine partie", H.evaluate("window.OLD===1&&!!BTNEW"))
    ok(
        "reprise après redémarrage",
        "dans la partie" not in M.inner_text("#app"),
        M.inner_text("#app")[:60].replace("\n", " "),
    )
    # 6 bis. statistiques sur plusieurs parties : valeurs calculées à la main
    H.evaluate(
        """()=>{ const g=(id,d,a,b,x)=>({id,at:d,src:'deezer',players:[{uid:'aaaaaaaaaaaa',name:a[0],av:'🐼',birth:1982,lev:'fac',score:a[1],pos:a[1]>=b[1]?1:2,h:1,ok:2,ko:1,best:3,par:1},{uid:b[2]||'bbbbbbbbbbbb',name:b[0],av:'🐸',birth:1986,lev:'fac',score:b[1],pos:b[1]>=a[1]?1:2,h:1,ok:1,ko:0,best:2,par:0}],songs:[0,1,2,3].map(k=>({y:1984+k,g:k<3?'rock':'pop',a:'A'+k,t:'T'+k,r:[[1,1,x],[1,0,0]]}))});
      window.KEEP=GAMES.list; GAMES.list=[g('g1','2026-12-01T20:00:00Z',['Max',12],['Lou',8],1),g('g2','2026-12-08T20:00:00Z',['max',6],['Louise',10],0),g('g3','2026-12-15T20:00:00Z',['Max',9],['Louise',9,'cccccccccccc'],1)]; }"""
    )
    r = H.evaluate(
        "(()=>{const C=stCompute(null);return {n:C.rows.length,rows:C.rows.map(r=>[r.name,r.games,r.wins,r.pts,r.songs,r.y,r.a,r.t,r.ok,r.ko,r.perf,r.dec[1980]]),d:stDuel(C.used,C.rows.find(r=>r.name==='Max').k,C.rows.find(r=>r.name==='Louise').k)}})()"
    )
    m, f = [next(x for x in r["rows"] if x[0] == n) for n in ("Max", "Louise")]
    ok("même personne reconnue malgré un autre prénom ou téléphone", r["n"] == 2, r["n"])
    ok(
        "totaux exacts",
        m[1:11] == [3, 2, 27, 12, 12, 12, 8, 6, 3, 8] and f[1:11] == [3, 2, 27, 12, 12, 0, 0, 3, 0, 0],
        r["rows"],
    )
    ok("face à face", r["d"] == {"a": 1, "b": 1, "n": 3}, r["d"])
    ok("réussite par époque", abs(m[11][0] / m[11][1] - 32 / 36) < 1e-6, m[11])
    H.evaluate("GAMES.view='all';stOpen()")
    time.sleep(0.4)
    shot(H, "pc_stats")
    H.click("[data-sclose]")
    H.evaluate("GAMES.list=window.KEEP")
    ok(
        "historique réservé à l'ordinateur",
        http(base + "/api/host/games") == 403 and http(base + "/api/host/game-del", {"ID": "x"}) == 403,
    )
    H.on("dialog", lambda d: d.accept())
    H.evaluate("stOpen()")
    G = json.load(open(STATS))
    H.locator("[data-sdel]").first.click()
    time.sleep(0.5)
    ok(
        "la partie choisie est supprimée du fichier, l'autre reste",
        json.load(open(STATS)) == G[:-1] and len(G) == 2,
        len(G),
    )
    H.click("[data-sclose]")
    # 7. longue absence : score gardé
    L.context.close()
    H.wait_for_function("[...NET.players.values()].some(p=>!p.online)", timeout=25000)
    lid = H.evaluate(
        "(()=>{const p=[...NET.players.values()].find(p=>!p.online); p.offAt-=2e5; GAME.scores[phoneIdx(p.id)]=7; return p.id})()"
    )
    H.evaluate("goReveal()")
    time.sleep(1.4)
    H.click("#btn-next")
    H.wait_for_function("GAME.log.length===1&&GAME.cur.armed&&GAME.cur.state==='listen'")
    ok("absent mis de côté", H.evaluate("id=>phoneIdx(id)", lid) < 0)
    H.evaluate("id=>netMsg({t:'online',id,online:true})", lid)
    H.evaluate("goReveal()")
    time.sleep(1.4)
    H.click("#btn-next")
    H.wait_for_function("GAME.log.length===2&&GAME.cur.armed&&GAME.cur.state==='listen'")
    ok("absent de retour avec son score", H.evaluate("id=>GAME.scores[phoneIdx(id)]", lid) == 7)
    # 7 bis. mode d'emploi et partage
    ok(
        "mode d'emploi en 4 langues, le manuel personnel reste sur l'ordinateur",
        [http(base + "/manual/" + x) for x in ("fr", "de", "en", "es", "perso", "xx")] == [200] * 4 + [404] * 2,
    )
    H.evaluate("manualOpen('')")
    time.sleep(0.8)
    ok(
        "mode d'emploi affiché dans le jeu, images comprises",
        H.frames[-1].evaluate("document.images.length === 2 && [...document.images].every((i) => i.naturalWidth > 0)"),
    )
    H.evaluate("$('manual-ov').querySelector('[data-mclose]').click()")
    H.evaluate("shareOpen()")
    H.wait_for_selector("#share-ov .qr svg")
    ok(
        "partage : lien de téléchargement ; pas d'app Android annoncée si le programme n'en a pas",
        "releases/latest" in H.inner_text("#share-ov")
        and "app.apk" not in H.inner_text("#share-ov")
        and http(base + "/app.apk") == 404,
    )
    H.evaluate("$('share-ov').querySelector('[data-mclose]').click()")
    # 8. sécurité et foule
    ok(
        "commandes réservées à l'ordinateur",
        [http(base + "/api/host/" + x, {}) for x in ("info", "kick", "quit", "push")] == [403] * 4
        and http("http://127.0.0.1:8777/api/host/quit", {}, {"Origin": "http://evil.com"}) == 403,
    )
    for i in range(22):
        http(
            base + "/api/join",
            {
                "Profile": {
                    "name": "<img src=x onerror=window.PWN=1>",
                    "birth": 1940 + 3 * i,
                    "res": "zz",
                    "genres": [{}],
                    "av": "<b>",
                }
            },
        )
    time.sleep(1)
    ok(
        "24 joueurs au plus, profils hostiles neutralisés",
        H.evaluate("NET.players.size") == 24 and not H.evaluate("window.PWN"),
    )
    H.evaluate("goReveal()")
    time.sleep(1.4)
    H.click("#btn-next")
    H.wait_for_function("GAME.log.length===3&&GAME.cur.armed&&GAME.cur.state==='listen'", timeout=20000)
    time.sleep(0.5)
    shot(H, "pc_24")
    H.evaluate("endGame()")
    H.click("#btn-setup")
    H.wait_for_function("!window.OLD&&BTV!=='%s'" % v1, timeout=9000)
    ok("ordinateur : rechargé seulement au retour au salon", True)
    time.sleep(3)
    ok("pas de rechargement en boucle", H.evaluate("(window.OLD2=1,sessionStorage.getItem('bt_v')===BTV)"))
    # 9. sans programme (double-clic), joueurs sur le même écran
    X = page("fichier", viewport={"width": 1366, "height": 850})
    X.goto("file://" + os.path.abspath("../server/web/blindtest.html"))
    X.wait_for_selector(".player-card")
    [X.locator(".p-age").nth(i).fill(a) for i, a in enumerate(("44", "40"))]
    X.evaluate("$('set-play').value='touch';$('set-visu').value='none'")
    X.check("#chk-demo")
    shot(X, "pc_local", full_page=True)
    X.click("#btn-start")
    X.wait_for_selector(".tc-lock")
    X.locator(".tslot").first.click()
    X.click("#btn-reveal")
    X.wait_for_selector("#rv-verdict")
    time.sleep(0.5)
    ok("mode sur un seul écran", "Points comptés" in X.inner_text("#rv-verdict") and X.locator(".tc").count() == 2)
    shot(X, "pc_local_jeu")
    Y = page("fichier2", viewport={"width": 1366, "height": 850})
    Y.goto("file://" + os.path.abspath("../server/web/blindtest.html"))
    Y.wait_for_selector(".player-card")
    [Y.locator(".p-age").nth(i).fill(a) for i, a in enumerate(("44", "9"))]
    Y.evaluate("$('set-play').value='touch';$('set-visu').value='none';$('set-input').value='write'")
    Y.check("#chk-demo")
    Y.click("#btn-start")
    Y.wait_for_selector(".tfin")
    shot(Y, "pc_local_ecrit")
    ok(
        "un seul écran, tout le monde écrit ; Auto à 9 ans : Découverte",
        Y.locator(".tfin").count() == 4 and Y.evaluate("GAME.cur.tp.map(t=>t.lev)") == ["fac", "dec"],
        Y.evaluate("GAME.cur.tp.map(t=>t.lev)"),
    )
    ok(
        "styles Jazz et Reggae : proposés et bien fournis",
        Y.evaluate(
            "['jazz','reggae'].every(g=>GENRES.some(x=>x[0]===g)&&allSongs().filter(s=>s.genre===g).length>150)"
        ),
    )
    ok(
        "un amateur de jazz et de reggae en reçoit nettement plus",
        Y.evaluate(
            """()=>{ const P=g=>({name:'a',birth:1980,res:[{c:'CH-R',from:1980,to:null}],genres:g}); const n=g=>{let k=0; for(let i=0;i<4;i++) k+=simulateGame([P(g),P(g)],allSongs(),30,.55,'auto',1,.6).picks.filter(x=>['jazz','reggae'].includes(x.s.genre)).length; return k;}; window.JR=[n(['jazz','reggae']),n([])]; return JR[0]>JR[1]*1.5; }"""
        ),
        Y.evaluate("JR"),
    )
    # 9 bis. chansons à plusieurs voix
    FE = Y.evaluate(
        """()=>{ const S=allSongs(), o={}, inp=GAME.st.input; GAME.st.input='tap'; const lv=GAME.players.map(p=>p.level); let bad=[], alone=0, n=0;
      const run=(title,name,artists)=>{ const s=S.find(x=>x.title===title); for(let q=0;q<150;q++){ GAME.players.forEach((p,i)=>p.level=LVK[(q+i)%4]); const c={s}; lvRound(c); c.track={name,artists}; lvFeat(c); o[title]=c.opts.artists[0]; c.tp.forEach(t=>{ n++; const L=t.pa.map(j=>c.opts.artists[j]); if(!t.pa.includes(0)||new Set(L).size!==L.length||L.length!==LVI[t.lev].n) bad.push([title,L]); if(L.some((a,k)=>t.pa[k]&&c.guests.some(g=>(' '+normBase(a)+' ').includes(' '+normBase(g)+' ')))) bad.push(['invité dans les fausses',L]); if(lvDuo(L[t.pa.indexOf(0)])&&!L.some((a,k)=>t.pa[k]&&lvDuo(a))) alone++; }); } };
      run('Wait for U','WAIT FOR U (feat. Drake & Tems)','Future & Drake & Tems'); run('Titanium','Titanium (feat. Sia)','David Guetta'); run('Marie','Marie','Johnny Hallyday'); run("Creepin'","Creepin' (with The Weeknd & 21 Savage)",'Metro Boomin & The Weeknd & 21 Savage'); run('La vie du bon côté','La vie du bon côté (feat. Lorelei. B)',"Keen' V & Lorelei B");
      GAME.st.input=inp; GAME.players.forEach((p,i)=>p.level=lv[i]); return {o,bad:bad.slice(0,3),alone,n}; }"""
    )
    ok(
        "chansons à plusieurs voix : tous les interprètes dans la bonne réponse, aucun dans les fausses, et pas seule en duo",
        FE["o"]["Wait for U"] == "Future, Drake & Tems"
        and FE["o"]["Titanium"] == "David Guetta & Sia"
        and FE["o"]["Marie"] == "Johnny Hallyday"
        and FE["o"]["La vie du bon côté"] == "Keen'V & Lorelei B"
        and not FE["bad"]
        and FE["alone"] == 0,
        FE,
    )
    # 9 ter. tout tient à l'écran du téléphone, même 8 propositions et 12 cartes sur le plus petit
    FIT = """([w,n,cards])=>{ const A=['Jane Birkin & Serge Gainsbourg','Creedence Clearwater Revival','Naestro, Maître Gims, Vitaa, Dadju & Slimane','Rage Against the Machine','The Beatles','Bénabar','Cassö, Raye & D-Block Europe','Grand Corps Malade'],B=['(They Long to Be) Close to You','Si seulement je pouvais lui manquer',"Everybody (Backstreet's Back)",'Docteur Renaud, Mister Renard','Lola','Butterfly','Candle in the Wind 1997','Paranoid']; ME.id='x'; FORM=null; ST={t:'state',phase:'listen',r:'r'+cards+n,name:'Max',av:'x',hue:20,lev:'mel',np:n,score:3,at:Date.now(),left:20000,total:30000,cards:Array.from({length:cards},(_,i)=>({year:1960+5*i,title:i?'Une chanson':'',birth:i?undefined:1})),artists:A.slice(0,n),titles:B.slice(0,n)}; SEL={r:ST.r,slot:null,a:null,ti:null,at:'',tt:'',lock:false}; draw(true); const b=[...document.querySelectorAll('.opts button'),$('stop')]; return b.length===2*n+1&&b.every(e=>{ const r=e.getBoundingClientRect(); return r.bottom<=innerHeight&&r.top>=0&&e.scrollHeight<=e.clientHeight+2&&r.height>=29; })&&!$('more'); }"""
    fr = []
    for w, h in ((320, 568), (320, 658), (375, 553), (390, 664), (412, 839)):
        Q = page("fit%dx%d" % (w, h), viewport={"width": w, "height": h}, has_touch=True, is_mobile=True)
        Q.goto("http://127.0.0.1:8777/j")
        Q.wait_for_selector("#f-name")
        for c in (1, 6, 14):
            for n in (4, 8):
                if not Q.evaluate(FIT, [w, n, c]):
                    fr.append((w, h, c, n))
        Q.evaluate("document.body.style.paddingTop='400px';moreNote()")
        ok("%d×%d : si quelque chose dépasse, un bouton le signale" % (w, h), Q.locator("#more").count() == 1)
        Q.close()
    ok("toutes les propositions visibles sans défiler, sur 5 tailles de téléphone", not fr, fr)
    # 10. musique classique
    CL = Y.evaluate("allSongs().filter(isClassic).map(s=>[s.year,s.artist,s.title,s.q,s.must])")
    ok(
        "classique : au moins 120 œuvres, années et recherche remplies",
        len(CL) >= 120 and all(1600 < c[0] < 2010 and all(c) for c in CL),
        len(CL),
    )
    SIM = """gs=>{ const G=gs.map((g,i)=>({name:'a'+i,birth:1960+6*i,res:[{c:'CH-R',from:1960+6*i,to:null}],genres:g})); let k=0; for(let i=0;i<5;i++) k+=simulateGame(G,allSongs(),20,.55,'auto',.1,.7).picks.filter(x=>isClassic(x.s)).length; return k/5; }"""
    c0, c1, c2, c3 = (
        Y.evaluate(SIM, [[], ["rock"]]),
        Y.evaluate(SIM, [["classique"]] + [[]] * 7),
        Y.evaluate(SIM, [["classique"], ["classique", "jazz"]]),
        Y.evaluate(SIM, [["classique"]]),
    )
    ok(
        "classique : jamais sans amateur, un peu pour un seul sur huit, beaucoup si tous aiment",
        c0 == 0 and 1 <= c1 <= 5 and 7 <= c2 <= 13 and c3 >= 9,
        [c0, c1, c2, c3],
    )
    ok(
        "classique : les propositions sont d'autres compositeurs, et jamais ailleurs",
        Y.evaluate(
            """()=>{ const S=allSongs(), C=new Set(S.filter(isClassic).map(s=>s.artist)), only=new Set(S.filter(s=>!isClassic(s)).map(s=>s.artist)); const b=S.find(s=>s.title==='Symphonie n° 5'), p=S.find(s=>s.artist==='Queen'); return ['dec','fac','mel'].every(l=>lvPick(lvRank(b).artists,l).every(a=>C.has(a))&&lvPick(lvRank(p).artists,l).every(a=>only.has(a))); }"""
        ),
    )
    ok(
        "classique : la bonne œuvre est choisie, pas une version pour chats ou une autre symphonie",
        Y.evaluate(
            """async()=>{ const s=allSongs().find(s=>s.title==='Symphonie n° 5'), T=(id,title,artist,rank,d=400)=>({id,title,artist:{name:artist},album:{title:'Album'},rank,duration:d,preview:'x'}); const k=jsonp, src=MUSIC.src; MUSIC.src='deezer'; jsonp=async()=>({data:[T(1,'Beethoven: Symphony No. 7 Allegro con brio','Berliner',900000),T(2,'Beethoven Symphony No. 5 Allegro con brio for Cats','Cat Music',900000),T(3,'Symphony No. 5 in C Minor, Op. 67: I. Allegro con brio (Beethoven)','Wiener Philharmoniker',500000),T(4,'Mahler: Symphony No. 5 Allegro brio','Berliner',900000)]}); const r=await previewResolve(s); jsonp=k; MUSIC.src=src; return r&&r.id===3; }"""
        ),
    )
    ok(
        "classique : compositeur seul accepté à l'écrit, siècle affiché",
        Y.evaluate(
            "['Beethoven','Bach','Tchaikovsky','Handel'].every((a,i)=>judgeAnswer({artist:a,title:'',year:''},{artist:['Ludwig van Beethoven','Jean-Sébastien Bach','Piotr Ilitch Tchaïkovski','Georg Friedrich Haendel'][i],title:'x',year:1800},1).artist)&&decLab(1787)==='XVIIIᵉ'&&decLab(1987)==='80s'"
        ),
    )
    # 10 bis. langues
    Z = page(
        "langue", locale="de-CH", **{k: v for k, v in p.devices["iPhone 13"].items() if k != "default_browser_type"}
    )
    Z.goto("http://127.0.0.1:8777/j")
    Z.wait_for_selector("#f-name")
    ok(
        "téléphone en allemand : page en allemand",
        "Vorname" in Z.inner_text("#app") and Z.locator("#f-ok").inner_text() == "Mitspielen",
        Z.inner_text("#app")[:80],
    )
    Z.click("[data-lang=es]")
    time.sleep(0.2)
    es = Z.locator("#f-ok").inner_text()
    Z.click("[data-lang=fr]")
    time.sleep(0.2)
    ok(
        "langue changée d'un toucher, puis retour au français",
        es == "Unirse a la partida" and Z.locator("#f-ok").inner_text() == "Rejoindre la partie",
        es,
    )
    Z.click("[data-lang=de]")
    Z.evaluate(
        "()=>{ME.id='x';FORM=null;ST={t:'state',phase:'listen',r:'z',name:'Zoé',av:'x',hue:20,lev:'fac',np:4,malus:1,score:3,at:Date.now(),left:20000,total:30000,cards:[{year:1990,birth:1},{year:1999,title:'Facile'}],artists:['Titre','Pause','Zazie','Musique'],titles:['Facile','Moyen','La Mer','Points']};SEL={r:'z',slot:0,a:1,ti:2,at:'',tt:'',lock:false};draw(true)}"
    )
    time.sleep(0.2)
    ok(
        "chansons et artistes jamais traduits",
        Z.locator("#q-a button").all_inner_texts() + Z.locator("#q-t button").all_inner_texts()
        == ["Titre", "Pause", "Zazie", "Musique", "Facile", "Moyen", "La Mer", "Points"]
        and "Facile" in Z.inner_text("#q-tl"),
        Z.inner_text("#q-tl"),
    )
    ok(
        "le reste est en allemand",
        all(
            x in Z.inner_text("#app")
            for x in ("Wer singt?", "Welcher Titel?", "STOPP! Ich bin sicher", "vor 1990", "alles richtig +2")
        ),
        Z.inner_text("#app")[-120:],
    )
    shot(Z, "tel_allemand")
    ok(
        "langue gardée au rechargement",
        (Z.reload(), Z.wait_for_selector(".langs .on"), Z.inner_text(".langs .on"))[2] == "Deutsch",
    )
    Z.close()
    Y.click("#langs [data-lang=en]") if Y.is_visible("#langs") else Y.evaluate("setLang('en')")
    time.sleep(0.4)
    ok(
        "ordinateur en anglais, historique des textes réversible",
        "Number of songs" in Y.evaluate("document.querySelector('#pnl-set').textContent")
        and Y.evaluate("(setLang('fr'),document.querySelector('#pnl-set').textContent)").count("Nombre de chansons")
        == 1,
    )
    # 11. téléphones reconnus
    stop()
    start()
    u2 = "http://127.0.0.1:8777/j"

    def tel(tag, mac):
        x = page(
            tag,
            **{
                **{k: v for k, v in p.devices["Pixel 5"].items() if k != "default_browser_type"},
                "extra_http_headers": {"X-Test-Mac": mac},
            },
        )
        x.goto(url)
        return x

    def fill(x, n, y):
        x.fill("#f-name", n)
        x.fill("#f-d", "3")
        x.fill("#f-m", "4")
        x.fill("#f-y", str(y))
        x.click("#f-ok")

    Z = tel("Zoé", "aa:aa:aa:aa:aa:01")
    time.sleep(0.6)
    ok("téléphone inconnu : le formulaire normal", Z.locator("#f-name").count() == 1)
    fill(Z, "Zoé", 1990)
    Z.click("[data-g=classique]")
    Z.click("#f-add")
    Z.fill(".stp input", "2001")
    Z.locator(".stp select").nth(1).select_option("BO")
    Z.click("[data-l=moy]")
    Z.click("#f-ok")
    Z.wait_for_selector("text=Tu es dans la partie")
    zu = Z.evaluate("ME.uid")
    time.sleep(0.5)
    Z.context.close()
    Z = tel("Zoé 2", "aa:aa:aa:aa:aa:01")
    Z.wait_for_selector("text=Re-bonjour Zoé")
    shot(Z, "tel_reconnu")
    Z.click("#k-yes")
    Z.wait_for_selector("text=Tu es dans la partie")
    me = Z.evaluate("[ME.uid,ME.p.res,ME.p.genres,ME.p.level,ME.p.done]")
    ok(
        "téléphone reconnu : un toucher, même parcours, goûts, niveau et statistiques",
        me == [zu, [{"c": "CH-R", "from": ""}, {"c": "BO", "from": "2001"}], ["classique"], "moy", True],
        me,
    )
    Z.click("#b-me")
    Z.fill("#f-name", "Zoé B")
    Z.fill("#f-name", "Zoé")
    Z.click("#f-ok")
    time.sleep(0.4)
    ok(
        "profil modifiable sans redonner le jour de naissance",
        Z.locator("#f-err").count() == 0 or not Z.inner_text("#f-err"),
    )
    Z.context.close()
    W = tel("autre Wi-Fi", "bb:bb:bb:bb:bb:02")
    time.sleep(0.5)
    fill(W, "zoé", 1990)
    W.wait_for_selector("text=Tu es dans la partie")
    ok(
        "autre adresse MAC : prénom et année suffisent, sans refaire le parcours",
        W.evaluate("[ME.uid,ME.p.genres,ME.p.res.length]") == [zu, ["classique"], 2],
    )
    time.sleep(0.5)
    W.context.close()
    V = tel("prêté", "aa:aa:aa:aa:aa:01")
    V.wait_for_selector("text=Re-bonjour Zoé")
    V.click("#k-no")
    time.sleep(0.5)
    ok("« Ce n'est pas moi » : formulaire vide, téléphone oublié", V.input_value("#f-name") == "")
    V.reload()
    time.sleep(0.8)
    ok("oublié pour de bon", V.locator("#f-name").count() == 1 and "Re-bonjour" not in V.inner_text("#app"))
    V.context.close()
    kn = open(KNOWN).read()
    ok(
        "aucune adresse MAC ni jour de naissance dans le fichier",
        "aa:aa" not in kn and "bb:bb" not in kn and '"d":' not in kn and "zoé" in kn.lower(),
    )
    ok(
        "pas d'adresse connue : rien n'est révélé",
        json.load(op.open(urllib.request.Request(base + "/api/known", data=b"{}")))["profile"] is None
        and http("http://127.0.0.1:8777/api/known", {}, {"Origin": "http://evil.com"}) == 405,
    )
    ok("aucune erreur JavaScript", not errs, errs)
    b.close()
if MISS is not None:
    json.dump(sorted(MISS), open("/tmp/i18n_manque.json", "w"), ensure_ascii=False, indent=0)
stop()
print("\nTOUT EST BON" if not fails else "\nÉCHECS : " + ", ".join(fails))
sys.exit(bool(fails))
