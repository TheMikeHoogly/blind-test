package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

/* ---------- Téléphones déjà venus ----------
   Chaque profil est gardé dans profils.json, à côté des statistiques. On le retrouve
   1. par le téléphone : empreinte de son adresse MAC (l'adresse elle-même n'est pas écrite) ;
   2. sinon par le prénom et l'année de naissance : les téléphones récents changent d'adresse MAC d'un Wi-Fi à l'autre. */

type known struct {
	Name    string          `json:"name"`
	Birth   int             `json:"birth"`
	Done    bool            `json:"done"`
	Macs    []string        `json:"macs,omitempty"`
	Seen    string          `json:"seen"`
	Profile json.RawMessage `json:"profile"`
}

const maxKnown, maxMacs = 200, 4

var knownMu sync.Mutex

// knownFile est le fichier des téléphones reconnus.
func knownFile() string { return filepath.Join(filepath.Dir(gamesFile()), "profils.json") }

// knownRead lit les profils connus.
func knownRead() []known { // knownMu doit être tenu
	l := []known{}
	f := knownFile()
	b, err := os.ReadFile(f)
	if err == nil && json.Unmarshal(b, &l) != nil {
		os.Rename(f, f+".illisible-"+time.Now().Format("20060102-150405"))
		return []known{}
	}
	return l
}

// knownWrite enregistre les profils connus.
func knownWrite(l []known) {
	b, err := json.Marshal(l)
	f := knownFile()
	if err != nil || os.MkdirAll(filepath.Dir(f), 0o755) != nil || os.WriteFile(f+".tmp", b, 0o600) != nil {
		return
	}
	os.Rename(f+".tmp", f)
}

var testMac = os.Getenv("BLINDTEST_TESTMAC") != "" // tests automatiques seulement : plusieurs « téléphones » sur un même ordinateur

// macKey donne l'empreinte de l'adresse MAC du téléphone, ou "" si elle est introuvable ou aléatoire.
func macKey(r *http.Request) string {
	m := ""
	if testMac {
		m = r.Header.Get("X-Test-Mac")
	} else if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		if ip := net.ParseIP(host); ip != nil && !ip.IsLoopback() {
			m = macOf(ip)
		}
	}
	if m == "" || m == "00:00:00:00:00:00" || m == "ff:ff:ff:ff:ff:ff" {
		return ""
	}
	s := sha256.Sum256([]byte("blindtest " + m))
	return hex.EncodeToString(s[:])[:24]
}

// nameKey normalise un prénom pour les comparaisons.
func nameKey(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }

// without retire x d'une liste.
func without(l []string, x string) []string {
	o := []string{}
	for _, v := range l {
		if v != x {
			o = append(o, v)
		}
	}
	return o
}

// remember : appelé quand un téléphone entre dans la partie ou change son profil.
func remember(mac string, profile json.RawMessage) {
	var p struct {
		Name  string
		Birth int
		Done  bool
	}
	if json.Unmarshal(profile, &p) != nil || nameKey(p.Name) == "" || p.Birth == 0 || len(profile) > 4096 {
		return
	}
	knownMu.Lock()
	defer knownMu.Unlock()
	l, at := knownRead(), -1
	for i := range l {
		if mac != "" {
			l[i].Macs = without(l[i].Macs, mac)
		}
		if nameKey(l[i].Name) == nameKey(p.Name) && l[i].Birth == p.Birth {
			at = i
		}
	}
	k := known{Name: p.Name, Birth: p.Birth}
	if at >= 0 {
		k = l[at]
		l = append(l[:at:at], l[at+1:]...)
	}
	if p.Done || !k.Done { // un profil vide n'efface jamais un parcours rempli
		k.Name, k.Done, k.Profile = p.Name, p.Done, profile
	}
	if mac != "" {
		k.Macs = append(k.Macs, mac)
		if len(k.Macs) > maxMacs {
			k.Macs = k.Macs[len(k.Macs)-maxMacs:]
		}
	}
	k.Seen = time.Now().Format("2006-01-02")
	if l = append(l, k); len(l) > maxKnown { // le plus ancien sort
		l = l[len(l)-maxKnown:]
	}
	knownWrite(l)
}

// knownPhone : « qui suis-je ? » {} ; « me connais-tu ? » {name,birth} ; « ce n'est pas moi » {forget:true}
func knownPhone(w http.ResponseWriter, r *http.Request) {
	var m struct {
		Name   string
		Birth  int
		Forget bool
	}
	if !readJSON(w, r, maxBody, &m) {
		return
	}
	mac := ""
	if m.Name == "" {
		mac = macKey(r)
	}
	knownMu.Lock()
	defer knownMu.Unlock()
	l := knownRead()
	for i := len(l) - 1; i >= 0; i-- {
		hit := m.Name != "" && nameKey(l[i].Name) == nameKey(m.Name) && l[i].Birth == m.Birth
		for _, x := range l[i].Macs {
			hit = hit || (mac != "" && x == mac)
		}
		if !hit {
			continue
		}
		if m.Forget {
			l[i].Macs = without(l[i].Macs, mac)
			knownWrite(l)
			break
		}
		reply(w, 200, map[string]any{"profile": l[i].Profile})
		return
	}
	reply(w, 200, map[string]any{"profile": nil})
}
