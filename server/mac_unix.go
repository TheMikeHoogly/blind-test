//go:build !windows

package main

import (
	"context"
	"net"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

// macOf : adresse matérielle d'un appareil du réseau local (vide si inconnue).
func macOf(ip net.IP) string {
	if runtime.GOOS == "linux" {
		b, _ := os.ReadFile("/proc/net/arp")
		for _, l := range strings.Split(string(b), "\n") {
			if f := strings.Fields(l); len(f) > 3 && f[0] == ip.String() {
				return macClean(f[3])
			}
		}
		return ""
	}
	ctx, stop := context.WithTimeout(context.Background(), 2*time.Second)
	defer stop()
	b, _ := exec.CommandContext(ctx, "/usr/sbin/arp", "-n", ip.String()).Output() // « ? (192.168.1.5) at a4:5e:60:1:2:3 on en0 … »
	f := strings.Fields(string(b))
	for i, x := range f {
		if x == "at" && i+1 < len(f) {
			return macClean(f[i+1])
		}
	}
	return ""
}

// macClean : macOS écrit « a:1:… » sans les zéros.
func macClean(s string) string {
	p := strings.Split(s, ":")
	if len(p) != 6 {
		return ""
	}
	for i := range p {
		if len(p[i]) == 1 {
			p[i] = "0" + p[i]
		}
	}
	m, err := net.ParseMAC(strings.Join(p, ":"))
	if err != nil {
		return ""
	}
	return m.String()
}
