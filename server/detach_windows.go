package main

import "os/exec"

// detach n'a rien à faire sous Windows : le navigateur est déjà indépendant.
func detach(c *exec.Cmd) {}
