package main

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"net/netip"
	"slices"
	"strings"
	"testing"
)

func testKey(b byte) (b64, hex string) {
	return base64.StdEncoding.EncodeToString(bytes.Repeat([]byte{b}, 32)), strings.Repeat(fmt.Sprintf("%02x", b), 32)
}

var (
	keyA, hexA = testKey(0xaa)
	keyB, hexB = testKey(0xbb)
	keyC, hexC = testKey(0xcc)
)

func TestParseConfig(t *testing.T) {
	cfg, err := ParseConfig(`
# comment
[INTERFACE]
privatekey=` + keyA + `
Address = 10.0.0.2/24, fd00::2/64
Address = 10.1.0.2
DNS = 10.0.0.1, fd00::1
MTU = 1280
ListenPort = 51820
PostUp = iptables -A FORWARD

[peer]
ALLOWEDIPS = 10.0.1.0/24, 10.0.0.1 # trailing comment
Endpoint = 127.0.0.1:51821
PersistentKeepalive = 25
PublicKey = ` + keyB + `

[Peer]
PublicKey = ` + keyC + `
PresharedKey = ` + keyA + `
Endpoint = [::1]:51822
AllowedIPs = fd00::1
PersistentKeepalive = off
`)
	if err != nil {
		t.Fatal(err)
	}

	want := strings.Join([]string{
		"private_key=" + hexA,
		"listen_port=51820",
		"public_key=" + hexB,
		"allowed_ip=10.0.1.0/24",
		"allowed_ip=10.0.0.1/32",
		"endpoint=127.0.0.1:51821",
		"persistent_keepalive_interval=25",
		"public_key=" + hexC,
		"preshared_key=" + hexA,
		"endpoint=[::1]:51822",
		"allowed_ip=fd00::1/128",
	}, "\n") + "\n"
	if cfg.UAPI != want {
		t.Errorf("UAPI:\n%s\nwant:\n%s", cfg.UAPI, want)
	}

	addrs := []netip.Addr{netip.MustParseAddr("10.0.0.2"), netip.MustParseAddr("fd00::2"), netip.MustParseAddr("10.1.0.2")}
	dns := []netip.Addr{netip.MustParseAddr("10.0.0.1"), netip.MustParseAddr("fd00::1")}
	if !slices.Equal(cfg.Addresses, addrs) || !slices.Equal(cfg.DNS, dns) || cfg.MTU != 1280 {
		t.Errorf("got Addresses=%v DNS=%v MTU=%d", cfg.Addresses, cfg.DNS, cfg.MTU)
	}

	cfg, err = ParseConfig("[Interface]\nPrivateKey = " + keyA + "\nAddress = 10.0.0.2\n")
	if err != nil || cfg.MTU != 1420 || cfg.UAPI != "private_key="+hexA+"\n" {
		t.Errorf("defaults: got %+v, %v", cfg, err)
	}
}

func TestParseConfig_Errors(t *testing.T) {
	iface := "[Interface]\nPrivateKey = " + keyA + "\nAddress = 10.0.0.1\n"
	shortKey := base64.StdEncoding.EncodeToString(make([]byte, 31))

	for cfg, want := range map[string]string{
		"[Interface]\nAddress = 10.0.0.1\n":         "missing PrivateKey",
		"[Interface]\nPrivateKey = " + keyA + "\n":  "missing Address",
		"[Interface]\nPrivateKey = " + shortKey:     "line 2: invalid key",
		"\nPrivateKey = " + keyA:                    "line 2: key outside of a section",
		"[Interface]\n# comment\n\nPrivateKey\n":    "line 4: expected key = value",
		iface + "[Bogus]\n":                         "line 4: unknown section",
		iface + "PublicKey = " + keyB:               `line 4: unknown key "PublicKey"`,
		iface + "DNS = 10.0.0.1, nope\n":            "line 4: ",
		iface + "ListenPort = 70000\n":              `line 4: invalid port "70000"`,
		iface + "[Peer]\nAllowedIPs = 10.0.0.0/8\n": "peer 1: missing PublicKey",
	} {
		if _, err := ParseConfig(cfg); err == nil || !strings.HasPrefix(err.Error(), want) {
			t.Errorf("%q: got %v, want %q", cfg, err, want)
		}
	}
}
