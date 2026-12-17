package main

import (
	"bytes"
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"os/exec"
	"strings"
)

func readKeychain(ctx context.Context, service string) ([]byte, error) {
	out, err := exec.CommandContext(ctx, "/usr/bin/security", "find-generic-password", "-s", service, "-w").Output()
	if err != nil {
		var exit *exec.ExitError
		if !errors.As(err, &exit) {
			return nil, fmt.Errorf("reading keychain item %q: %w", service, err)
		}
		if exit.ExitCode() == 44 {
			return nil, fmt.Errorf("no keychain item with service %q", service)
		}
		if msg := strings.TrimSpace(string(exit.Stderr)); msg != "" {
			return nil, fmt.Errorf("reading keychain item %q: %s", service, msg)
		}
		return nil, fmt.Errorf("reading keychain item %q: %w", service, err)
	}

	return decodeSecurityPassword(out), nil
}

func decodeSecurityPassword(out []byte) []byte {
	out = bytes.TrimSuffix(out, []byte("\n"))
	if decoded, err := hex.DecodeString(string(out)); err == nil {
		return decoded
	}

	return out
}

const keychainHelp = `
		Config may also be "keychain:<service>" to read the configuration
		from a generic password in your keychain.
`
