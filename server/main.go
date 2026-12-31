// Blind Test : petit serveur local.
//
// Copyright (C) 2026 TheMikeHoogly et les contributeurs
// SPDX-License-Identifier: GPL-3.0-or-later
//
// - Sur l'ordinateur qui héberge : http://127.0.0.1:8777/blindtest.html (musique, écran commun, arbitre de la partie)
// - Sur les téléphones du même Wi-Fi : http://<adresse locale>:8777/j (console individuelle)
// Le serveur ne fait que relayer : la page de l'ordinateur décide de tout (chansons, points, équilibre).
// Aucune donnée ne sort du réseau local. Bibliothèque standard uniquement.
package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	port       = "8777" // fixe : les réglages du navigateur sont liés à cette adresse
	version    = "2.18"
	maxPlayers = 24
	maxBody    = 16 << 10
)

//go:embed web/*.html
var embedded embed.FS

type player struct {
	id, key string
	profile json.RawMessage
	state   []byte                 // dernier état envoyé par l'ordinateur
	conns   map[chan struct{}]bool // téléphones branchés (en général un seul)
}

type hub struct {
	mu       sync.Mutex
	players  map[string]*player
	order    []string
	host     chan []byte // file de la page hôte active
	hostSeen time.Time
}

var h = &hub{players: map[string]*player{}, hostSeen: time.Now()}

// token tire n octets au hasard, en hexadécimal : identifiants et clés des téléphones.
func token(n int) string { b := make([]byte, n); rand.Read(b); return hex.EncodeToString(b) }

// hexOK contrôle un identifiant ou une clé reçus d'un téléphone.
func hexOK(s string, n int) bool { _, err := hex.DecodeString(s); return err == nil && len(s) == n }

// toHost : h.mu doit être tenu
func (h *hub) toHost(v any) {
	if h.host == nil {
		return
	}
	b, _ := json.Marshal(v)
	select {
	case h.host <- b:
	default: // file pleine (page hôte figée) : elle se resynchronisera en se reconnectant
		close(h.host)
		h.host = nil
	}
}

// wake réveille les flux d'événements du téléphone : son état a changé.
func (p *player) wake() {
	for c := range p.conns {
		select {
		case c <- struct{}{}:
		default:
		}
	}
}

// view est ce que la page hôte sait d'un joueur (jamais sa clé).
func (p *player) view() map[string]any {
	return map[string]any{"id": p.id, "profile": p.profile, "online": len(p.conns) > 0}
}

// reply répond en JSON.
func reply(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

// isLocal : la requête vient-elle de cet ordinateur, par 127.0.0.1 ?
// L'en-tête Host est vérifié aussi, pour qu'un site web extérieur ne puisse pas se faire passer pour la page hôte.
func isLocal(r *http.Request) bool {
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil || !net.ParseIP(ip).IsLoopback() {
		return false
	}
	return r.Host == "127.0.0.1:"+port || r.Host == "localhost:"+port
}

// sameOrigin refuse les requêtes lancées par un autre site ouvert dans le même navigateur.
func sameOrigin(r *http.Request) bool {
	o := r.Header.Get("Origin")
	return o == "" || o == "http://"+r.Host
}

// hostOnly réserve une route à l'ordinateur qui héberge la partie.
func hostOnly(f http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !isLocal(r) || !sameOrigin(r) {
			reply(w, 403, map[string]string{"error": "réservé à l'ordinateur qui héberge la partie"})
			return
		}
		f(w, r)
	}
}

// readJSON lit le corps d'une requête, limité en taille ; false si la réponse d'erreur est déjà partie.
func readJSON(w http.ResponseWriter, r *http.Request, limit int64, v any) bool {
	if r.Method != http.MethodPost || !sameOrigin(r) {
		reply(w, 405, map[string]string{"error": "méthode refusée"})
		return false
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit)).Decode(v); err != nil {
		reply(w, 400, map[string]string{"error": "message illisible"})
		return false
	}
	return true
}

/* ---------- Adresses du réseau local ---------- */

type addr struct {
	IP    string `json:"ip"`
	Name  string `json:"name"`
	URL   string `json:"url"`
	score int
}

// localAddrs donne les adresses du réseau local, la plus probable en premier (celle du QR code).
func localAddrs() []addr {
	if f := os.Getenv("BLINDTEST_ADDRS"); f != "" { // Android interdit à un programme de lister les réseaux : l'app écrit la liste dans ce fichier
		out := []addr{}
		b, _ := os.ReadFile(f)
		for _, l := range strings.Split(string(b), "\n") {
			if p := strings.SplitN(strings.TrimSpace(l), " ", 2); len(p) == 2 && net.ParseIP(p[0]) != nil {
				out = append(out, addr{p[0], p[1], "http://" + p[0] + ":" + port + "/j", 0})
			}
		}
		return out
	}
	def := ""
	if c, err := net.Dial("udp4", "192.0.2.1:9"); err == nil { // n'envoie rien : donne juste l'interface de la route par défaut
		def = c.LocalAddr().(*net.UDPAddr).IP.String()
		c.Close()
	}
	virtual := []string{"vethernet", "virtualbox", "vmware", "vmnet", "wsl", "docker", "veth", "br-", "bridge", "tailscale", "zerotier", "hyper-v", "utun", "tun", "tap", "vpn", "wireguard", "wg", "bluetooth", "loopback", "nordlynx", "awdl", "llw"}
	var out []addr
	ifs, _ := net.Interfaces()
	for _, it := range ifs {
		if it.Flags&net.FlagUp == 0 || it.Flags&net.FlagLoopback != 0 {
			continue
		}
		as, _ := it.Addrs()
		for _, a := range as {
			n, ok := a.(*net.IPNet)
			if !ok {
				continue
			}
			ip := n.IP.To4()
			if ip == nil || ip.IsLinkLocalUnicast() {
				continue
			}
			s := 0
			if ip.IsPrivate() {
				s += 4
			}
			if ip.String() == def {
				s += 3
			}
			if ip[0] == 192 {
				s++
			}
			low := strings.ToLower(it.Name)
			for _, v := range virtual {
				if strings.Contains(low, v) {
					s -= 10
					break
				}
			}
			out = append(out, addr{ip.String(), it.Name, "http://" + ip.String() + ":" + port + "/j", s})
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].score > out[j].score })
	return out
}

/* ---------- Flux d'événements (SSE) ---------- */

// sse prépare une réponse « text/event-stream ».
func sse(w http.ResponseWriter) *http.ResponseController {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(200)
	return http.NewResponseController(w)
}

// send envoie un message sur un flux ; false si la connexion est morte.
func send(w http.ResponseWriter, rc *http.ResponseController, b []byte) bool {
	rc.SetWriteDeadline(time.Now().Add(15 * time.Second)) // un téléphone éteint ne bloque rien
	if _, err := fmt.Fprintf(w, "data: %s\n\n", b); err != nil {
		return false
	}
	return rc.Flush() == nil
}

var beat = []byte(`{"t":"beat"}`)

// hostEvents est le flux de la page hôte : arrivées, départs et actions des joueurs. La dernière page ouverte commande.
func hostEvents(w http.ResponseWriter, r *http.Request) {
	ch := make(chan []byte, 1024)
	h.mu.Lock()
	if h.host != nil { // une autre fenêtre du jeu était ouverte : la plus récente prend la main
		b, _ := json.Marshal(map[string]string{"t": "replaced"})
		select {
		case h.host <- b:
		default:
		}
		close(h.host)
	}
	h.host = ch
	list := []any{}
	for _, id := range h.order {
		list = append(list, h.players[id].view())
	}
	h.toHost(map[string]any{"t": "all", "players": list})
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		if h.host == ch {
			h.host = nil
		}
		h.hostSeen = time.Now()
		h.mu.Unlock()
	}()
	rc := sse(w)
	tk := time.NewTicker(8 * time.Second)
	defer tk.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case b, ok := <-ch:
			if !ok || !send(w, rc, b) {
				return
			}
		case <-tk.C:
			if !send(w, rc, beat) {
				return
			}
		}
	}
}

// auth retrouve un joueur par son identifiant et sa clé.
func auth(id, key string) *player { // h.mu doit être tenu
	p := h.players[id]
	if p == nil || key == "" || p.key != key {
		return nil
	}
	return p
}

// phoneEvents est le flux d'un téléphone : son état, à chaque changement.
func phoneEvents(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	h.mu.Lock()
	p := auth(q.Get("id"), q.Get("key"))
	if p == nil {
		h.mu.Unlock()
		reply(w, 404, map[string]string{"error": "inconnu"})
		return
	}
	c := make(chan struct{}, 1)
	c <- struct{}{}
	p.conns[c] = true
	h.toHost(map[string]any{"t": "online", "id": p.id, "online": true})
	h.mu.Unlock()
	defer func() {
		h.mu.Lock()
		delete(p.conns, c)
		if len(p.conns) == 0 && h.players[p.id] == p {
			h.toHost(map[string]any{"t": "online", "id": p.id, "online": false})
		}
		h.mu.Unlock()
	}()
	rc := sse(w)
	tk := time.NewTicker(8 * time.Second)
	defer tk.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-c:
			h.mu.Lock()
			gone := h.players[p.id] != p
			st, hostOn := p.state, h.host != nil
			h.mu.Unlock()
			if gone {
				send(w, rc, []byte(`{"t":"kicked"}`))
				return
			}
			if st == nil {
				st = []byte(fmt.Sprintf(`{"t":"state","phase":"lobby","host":%v}`, hostOn))
			}
			if !send(w, rc, st) {
				return
			}
		case <-tk.C:
			if !send(w, rc, beat) {
				return
			}
		}
	}
}

/* ---------- Actions ---------- */

// join inscrit un téléphone, ou met son profil à jour s'il est déjà connu.
func join(w http.ResponseWriter, r *http.Request) {
	var m struct {
		ID, Key string
		Profile json.RawMessage
	}
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	var obj map[string]any
	if json.Unmarshal(m.Profile, &obj) != nil || obj == nil {
		reply(w, 400, map[string]string{"error": "profil illisible"})
		return
	}
	var compact bytes.Buffer
	json.Compact(&compact, m.Profile)
	h.mu.Lock()
	defer h.mu.Unlock()
	p := auth(m.ID, m.Key)
	if p == nil {
		if len(h.players) >= maxPlayers {
			reply(w, 409, map[string]string{"error": fmt.Sprintf("La partie est complète (%d joueurs).", maxPlayers)})
			return
		}
		id, key := token(6), token(16)
		if hexOK(m.ID, 12) && hexOK(m.Key, 32) && h.players[m.ID] == nil { // le serveur a redémarré : le téléphone garde son identité, donc son score
			id, key = m.ID, m.Key
		}
		p = &player{id: id, key: key, conns: map[chan struct{}]bool{}}
		h.players[p.id] = p
		h.order = append(h.order, p.id)
	}
	if !bytes.Equal(p.profile, compact.Bytes()) { // nouveau ou modifié : on s'en souvient pour la prochaine fois
		prof := append(json.RawMessage{}, compact.Bytes()...)
		go func() { remember(macKey(r), prof) }() // la recherche de l'adresse peut prendre une seconde : jamais sous le verrou
	}
	p.profile = compact.Bytes()
	h.toHost(map[string]any{"t": "player", "player": p.view()})
	reply(w, 200, map[string]string{"id": p.id, "key": p.key})
}

// remove retire un joueur.
func remove(id string) { // h.mu doit être tenu
	p := h.players[id]
	if p == nil {
		return
	}
	delete(h.players, id)
	for i, x := range h.order {
		if x == id {
			h.order = append(h.order[:i:i], h.order[i+1:]...)
			break
		}
	}
	p.wake()
	h.toHost(map[string]any{"t": "left", "id": id})
}

// act transmet une action (choix, stop, prêt…) à la page hôte, sans l'interpréter.
func act(w http.ResponseWriter, r *http.Request) {
	var m struct {
		ID, Key string
		Msg     json.RawMessage
	}
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	p := auth(m.ID, m.Key)
	if p == nil {
		reply(w, 404, map[string]string{"error": "inconnu"})
		return
	}
	h.toHost(map[string]any{"t": "act", "id": p.id, "msg": m.Msg})
	var st struct { // chanson en cours pour ce joueur : un téléphone resté sur l'écran d'avant le voit et se rebranche
		R any `json:"r"`
	}
	json.Unmarshal(p.state, &st)
	reply(w, 200, map[string]any{"ok": h.host != nil, "r": st.R})
}

// leave : le joueur quitte la partie de lui-même.
func leave(w http.ResponseWriter, r *http.Request) {
	var m struct{ ID, Key string }
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if p := auth(m.ID, m.Key); p != nil {
		remove(p.id)
	}
	reply(w, 200, map[string]bool{"ok": true})
}

// push reçoit de la page hôte l'état à afficher sur chaque téléphone.
func push(w http.ResponseWriter, r *http.Request) {
	var m struct{ States map[string]json.RawMessage }
	if !readJSON(w, r, 4<<20, &m) {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for id, st := range m.States {
		if p := h.players[id]; p != nil {
			var b bytes.Buffer
			if json.Compact(&b, st) == nil {
				p.state = b.Bytes()
				p.wake()
			}
		}
	}
	reply(w, 200, map[string]bool{"ok": true})
}

// kick : la page hôte retire un joueur.
func kick(w http.ResponseWriter, r *http.Request) {
	var m struct{ ID string }
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	remove(m.ID)
	reply(w, 200, map[string]bool{"ok": true})
}

/* ---------- Historique des parties (statistiques) ---------- */

var gamesMu sync.Mutex

// gamesFile est le fichier des parties enregistrées, dans le dossier de réglages de l'utilisateur.
func gamesFile() string {
	if f := os.Getenv("BLINDTEST_STATS"); f != "" {
		return f
	}
	d, err := os.UserConfigDir()
	if err != nil {
		d = "."
	}
	return filepath.Join(d, "BlindTest", "parties.json")
}

// gamesRead : gamesMu doit être tenu. Un fichier illisible est mis de côté, jamais effacé.
func gamesRead() ([]json.RawMessage, error) {
	f := gamesFile()
	b, err := os.ReadFile(f)
	if errors.Is(err, os.ErrNotExist) {
		return []json.RawMessage{}, nil
	}
	if err != nil {
		return nil, err
	}
	l := []json.RawMessage{}
	if json.Unmarshal(b, &l) != nil {
		if err := os.Rename(f, f+".illisible-"+time.Now().Format("20060102-150405")); err != nil {
			return nil, err
		}
		return []json.RawMessage{}, nil
	}
	return l, nil
}

// gamesWrite écrit les parties d'un seul coup (fichier provisoire puis renommage).
func gamesWrite(l []json.RawMessage) error {
	f := gamesFile()
	if err := os.MkdirAll(filepath.Dir(f), 0o755); err != nil {
		return err
	}
	b, err := json.Marshal(l)
	if err != nil {
		return err
	}
	if err := os.WriteFile(f+".tmp", b, 0o600); err != nil {
		return err
	}
	return os.Rename(f+".tmp", f)
}

// gamesList envoie les parties enregistrées à la page hôte.
func gamesList(w http.ResponseWriter, r *http.Request) {
	gamesMu.Lock()
	defer gamesMu.Unlock()
	l, err := gamesRead()
	if err != nil {
		reply(w, 500, map[string]string{"error": err.Error()})
		return
	}
	reply(w, 200, map[string]any{"games": l, "file": gamesFile()})
}

// gameID lit l'identifiant d'une partie.
func gameID(g json.RawMessage) string {
	var x struct{ ID string }
	json.Unmarshal(g, &x)
	return x.ID
}

// gamesChange applique une modification au fichier des parties, une à la fois.
func gamesChange(w http.ResponseWriter, change func([]json.RawMessage) []json.RawMessage) {
	gamesMu.Lock()
	defer gamesMu.Unlock()
	l, err := gamesRead()
	if err == nil {
		err = gamesWrite(change(l))
	}
	if err != nil {
		reply(w, 500, map[string]string{"error": err.Error()})
		return
	}
	reply(w, 200, map[string]bool{"ok": true})
}

// gameAdd enregistre une partie.
func gameAdd(w http.ResponseWriter, r *http.Request) {
	var g json.RawMessage
	if !readJSON(w, r, 1<<20, &g) {
		return
	}
	if gameID(g) == "" {
		reply(w, 400, map[string]string{"error": "partie sans identifiant"})
		return
	}
	gamesChange(w, func(l []json.RawMessage) []json.RawMessage { return append(l, g) })
}

// gameDel supprime une partie.
func gameDel(w http.ResponseWriter, r *http.Request) {
	var m struct{ ID string }
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	gamesChange(w, func(l []json.RawMessage) []json.RawMessage {
		k := []json.RawMessage{}
		for _, g := range l {
			if gameID(g) != m.ID {
				k = append(k, g)
			}
		}
		return k
	})
}

/* ---------- Démarrage ---------- */

// apkFile est l'app Android à partager : indiquée par l'app elle-même (BLINDTEST_APK), ou posée à côté du programme
// (ou dans un dossier « partager »). "" s'il n'y en a pas.
func apkFile() string {
	l := []string{os.Getenv("BLINDTEST_APK")}
	if exe, err := os.Executable(); err == nil {
		d := filepath.Dir(exe)
		l = append(l, filepath.Join(d, "BlindTest_Android.apk"), filepath.Join(d, "partager", "BlindTest_Android.apk"))
	}
	for _, f := range l {
		if s, err := os.Stat(f); f != "" && err == nil && s.Mode().IsRegular() {
			return f
		}
	}
	return ""
}

// openBrowser ouvre le jeu dans le navigateur.
func openBrowser(u string) {
	var err error
	switch runtime.GOOS {
	case "windows":
		err = exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
	case "darwin":
		// Chrome si possible (effets testés avec Chrome), sinon le navigateur par défaut
		if exec.Command("open", "-a", "Google Chrome", u).Run() != nil {
			err = exec.Command("open", u).Run()
		}
	default:
		err = exec.Command("xdg-open", u).Start()
	}
	if err != nil {
		fmt.Println("  Ouvrez vous-même cette adresse :", u)
	}
}

// alreadyRunning indique si le jeu tourne déjà : dans ce cas, on ouvre seulement la page.
func alreadyRunning() bool {
	c := http.Client{Timeout: 2 * time.Second}
	r, err := c.Get("http://127.0.0.1:" + port + "/api/ping")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(r.Body, 200))
	return strings.Contains(string(b), "blindtest")
}

// fatal affiche une erreur qui empêche de démarrer, puis quitte.
func fatal(msg string) {
	fmt.Println("\n  " + msg)
	if runtime.GOOS == "windows" {
		fmt.Println("\n  Appuyez sur Entrée pour fermer.")
		fmt.Scanln()
	}
	if runtime.GOOS == "darwin" {
		exec.Command("osascript", "-e", `display alert "Blind Test" message "`+strings.ReplaceAll(msg, `"`, `'`)+`"`).Run()
	}
	os.Exit(1)
}

// main démarre le serveur, puis ouvre le jeu.
func main() {
	noOpen := flag.Bool("no-open", false, "ne pas ouvrir le navigateur")
	autoQuit := flag.Bool("auto-quit", false, "s'arrêter quand la page du jeu est fermée depuis 10 minutes (app Mac)")
	withParent := flag.Bool("with-parent", false, "s'arrêter quand l'entrée standard se ferme (app Android)")
	flag.Parse()
	if *withParent {
		go func() { io.Copy(io.Discard, os.Stdin); os.Exit(0) }()
	}
	home := "http://127.0.0.1:" + port + "/blindtest.html"

	// App Mac : ce premier processus lance le serveur en arrière-plan puis se termine,
	// pour qu'un nouveau double-clic sur l'app rouvre toujours la page du jeu.
	if exe, err := os.Executable(); err == nil && runtime.GOOS == "darwin" && strings.Contains(exe, ".app/Contents/MacOS/") && !*autoQuit {
		if !alreadyRunning() {
			c := exec.Command(exe, "-auto-quit", "-no-open")
			detach(c)
			if err := c.Start(); err != nil {
				fatal("Impossible de démarrer : " + err.Error())
			}
			ok := false
			for i := 0; i < 40 && !ok; i++ {
				time.Sleep(200 * time.Millisecond)
				ok = alreadyRunning()
			}
			if !ok {
				os.Exit(1) // le serveur a déjà affiché son message d'erreur
			}
		}
		openBrowser(home)
		return
	}

	// Pages : celles intégrées au programme, ou celles d'un dossier « web » posé à côté (pour développer)
	var pages fs.FS
	pages, _ = fs.Sub(embedded, "web")
	if exe, err := os.Executable(); err == nil {
		dir := filepath.Join(filepath.Dir(exe), "web")
		if _, err := os.Stat(filepath.Join(dir, "phone.html")); err == nil {
			pages = os.DirFS(dir)
			fmt.Println("  (pages lues dans", dir+")")
		}
	}
	// Empreinte des pages : une page restée ouverte la compare à la sienne et se recharge si le programme a changé
	stamp := func() string {
		s := sha256.New()
		for _, n := range []string{"phone.html", "blindtest.html"} {
			b, _ := fs.ReadFile(pages, n)
			s.Write(b)
		}
		return version + "-" + hex.EncodeToString(s.Sum(nil))[:8]
	}
	page := func(name string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			b, err := fs.ReadFile(pages, name)
			if err != nil {
				http.Error(w, "page absente", 500)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Write(bytes.Replace(b, []byte("__BTV__"), []byte(stamp()), 1))
		}
	}
	mux := http.NewServeMux()
	phone, game := page("phone.html"), page("blindtest.html")
	mux.HandleFunc("/j", phone)
	mux.HandleFunc("/blindtest.html", func(w http.ResponseWriter, r *http.Request) {
		if isLocal(r) {
			game(w, r)
			return
		}
		http.Redirect(w, r, "/j", http.StatusFound)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") || r.URL.Path == "/favicon.ico" {
			http.NotFound(w, r)
			return
		}
		if isLocal(r) {
			http.Redirect(w, r, "/blindtest.html", http.StatusFound)
			return
		}
		http.Redirect(w, r, "/j", http.StatusFound)
	})
	// Modes d'emploi : manual_fr.html, manual_de.html… ; un manuel personnel éventuel reste sur l'appareil du jeu
	mux.HandleFunc("/manual/", func(w http.ResponseWriter, r *http.Request) {
		lang := strings.TrimPrefix(r.URL.Path, "/manual/")
		b, err := fs.ReadFile(embedded, "web/manual_"+lang+".html")
		if err != nil || len(b) == 0 || (lang == "perso" && !isLocal(r)) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(b)
	})
	// L'app Android, à installer sans Internet depuis le même Wi-Fi
	mux.HandleFunc("/app.apk", func(w http.ResponseWriter, r *http.Request) {
		f := apkFile()
		if f == "" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/vnd.android.package-archive")
		w.Header().Set("Content-Disposition", `attachment; filename="BlindTest_Android.apk"`)
		http.ServeFile(w, r, f)
	})
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, map[string]string{"app": "blindtest", "v": stamp()})
	})
	mux.HandleFunc("/api/join", join)
	mux.HandleFunc("/api/known", knownPhone)
	mux.HandleFunc("/api/act", act)
	mux.HandleFunc("/api/leave", leave)
	mux.HandleFunc("/api/events", phoneEvents)
	mux.HandleFunc("/api/host/info", hostOnly(func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, map[string]any{"app": "blindtest", "version": version, "os": runtime.GOOS, "addrs": localAddrs(), "max": maxPlayers, "apk": apkFile() != ""})
	}))
	mux.HandleFunc("/api/host/events", hostOnly(hostEvents))
	mux.HandleFunc("/api/host/push", hostOnly(push))
	mux.HandleFunc("/api/host/kick", hostOnly(kick))
	mux.HandleFunc("/api/host/games", hostOnly(gamesList))
	mux.HandleFunc("/api/host/game", hostOnly(gameAdd))
	mux.HandleFunc("/api/host/game-del", hostOnly(gameDel))
	mux.HandleFunc("/api/host/quit", hostOnly(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			reply(w, 405, nil)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
		go func() { time.Sleep(400 * time.Millisecond); os.Exit(0) }()
	}))

	if alreadyRunning() {
		if !*noOpen {
			openBrowser(home)
		}
		return
	}
	// Windows accepte d'écouter sur 0.0.0.0 même si un autre programme tient déjà 127.0.0.1 sur le même port :
	// le navigateur parlerait alors à cet autre programme. On vérifie donc avant de démarrer.
	if c, err := net.DialTimeout("tcp4", "127.0.0.1:"+port, 1500*time.Millisecond); err == nil {
		c.Close()
		fatal("Un autre programme répond déjà sur le port " + port + ", sans doute l'ancien lanceur du Blind Test (une fenêtre noire Python).\n  Fermez cette fenêtre, puis relancez Blind Test.")
	}
	ln, err := net.Listen("tcp4", "0.0.0.0:"+port)
	if err != nil {
		if errors.Is(err, os.ErrPermission) {
			fatal("Le système refuse l'ouverture du port " + port + ".")
		}
		fatal("Le port " + port + " est déjà pris par un autre programme (peut-être l'ancien lanceur du Blind Test). Fermez-le, puis relancez.")
	}
	fmt.Println()
	fmt.Println("  BLIND TEST", version)
	fmt.Println("  ----------------------------------------------------------")
	fmt.Println("  Jeu (sur cet ordinateur) :", home)
	if a := localAddrs(); len(a) > 0 {
		fmt.Println("  Téléphones (même Wi-Fi)  :", a[0].URL)
	} else {
		fmt.Println("  Aucun réseau trouvé : connectez cet ordinateur au Wi-Fi.")
	}
	fmt.Println()
	fmt.Println("  Laissez cette fenêtre ouverte pendant la partie ; fermez-la pour arrêter.")
	if !*noOpen {
		go openBrowser(home)
	}
	if *autoQuit {
		go func() {
			for range time.Tick(20 * time.Second) {
				h.mu.Lock()
				idle := h.host == nil && time.Since(h.hostSeen) > 10*time.Minute
				h.mu.Unlock()
				if idle {
					os.Exit(0)
				}
			}
		}()
	}
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: 2 * time.Minute}
	fatal(srv.Serve(ln).Error())
}
