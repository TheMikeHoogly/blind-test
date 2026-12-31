package main

import (
	"encoding/binary"
	"net"
	"syscall"
	"unsafe"
)

var sendARP = syscall.NewLazyDLL("iphlpapi.dll").NewProc("SendARP")

// macOf : adresse matérielle d'un appareil du réseau local (vide si inconnue).
func macOf(ip net.IP) string {
	ip = ip.To4()
	if ip == nil || sendARP.Find() != nil {
		return ""
	}
	var mac [8]byte
	n := uint32(len(mac))
	r, _, _ := sendARP.Call(uintptr(binary.LittleEndian.Uint32(ip)), 0, uintptr(unsafe.Pointer(&mac[0])), uintptr(unsafe.Pointer(&n)))
	if r != 0 || n != 6 {
		return ""
	}
	return net.HardwareAddr(mac[:6]).String()
}
