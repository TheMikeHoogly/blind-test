//go:build !windows

package main

import (
	"os/exec"
	"syscall"
)

// detach sépare un programme lancé (le navigateur) du nôtre : il reste ouvert quand le jeu s'arrête.
func detach(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{Setsid: true} }
