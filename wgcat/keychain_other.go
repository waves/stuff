//go:build !darwin

package main

import (
	"context"
	"errors"
)

const keychainHelp = ""

var errKeychainUnsupported = errors.New("keychain is only supported on macOS")

func readKeychain(context.Context, string) ([]byte, error) {
	return nil, errKeychainUnsupported
}
