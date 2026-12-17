package main

import (
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"strconv"
	"strings"
)

type Config struct {
	Addresses []netip.Addr
	DNS       []netip.Addr
	MTU       int
	UAPI      string
}

var (
	errExpectedKeyValue  = errors.New("expected key = value")
	errKeyOutsideSection = errors.New("key outside of a section")
	errMissingPrivateKey = errors.New("missing PrivateKey in [Interface]")
	errMissingAddress    = errors.New("missing Address in [Interface]")
	errInvalidKey        = errors.New("invalid key")
	errUnknownSection    = errors.New("unknown section")
	errUnknownKey        = errors.New("unknown key")
	errMissingPublicKey  = errors.New("missing PublicKey")
)

type peer struct {
	publicKey string
	settings  []string
}

func ParseConfig(raw string) (*Config, error) {
	cfg := &Config{MTU: 1420}
	var privateKey string
	var device []string
	var peers []*peer
	var p *peer
	var section string
	var lineno int

	for line := range strings.Lines(raw) {
		lineno++
		line, _, _ := strings.Cut(line, "#")
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}

		if name, ok := strings.CutPrefix(line, "["); ok {
			section = strings.ToLower(strings.TrimSuffix(name, "]"))
			switch section {
			case "interface":
			case "peer":
				p = &peer{}
				peers = append(peers, p)
			default:
				return nil, fmt.Errorf("line %d: %w %s", lineno, errUnknownSection, line)
			}
			continue
		}

		key, value, ok := strings.Cut(line, "=")
		if !ok {
			return nil, fmt.Errorf("line %d: %w", lineno, errExpectedKeyValue)
		}
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		if section == "" {
			return nil, fmt.Errorf("line %d: %w", lineno, errKeyOutsideSection)
		}

		var err error
		switch section + "." + strings.ToLower(key) {
		case "interface.privatekey":
			privateKey, err = keyHex(value)
		case "interface.listenport":
			var port int
			port, err = parsePort(value)
			device = append(device, fmt.Sprintf("listen_port=%d", port))
		case "interface.address":
			var prefixes []netip.Prefix
			prefixes, err = parsePrefixes(value)
			for _, prefix := range prefixes {
				cfg.Addresses = append(cfg.Addresses, prefix.Addr())
			}
		case "interface.dns":
			for s := range strings.SplitSeq(value, ",") {
				addr, perr := netip.ParseAddr(strings.TrimSpace(s))
				err = errors.Join(err, perr)
				cfg.DNS = append(cfg.DNS, addr)
			}
		case "interface.mtu":
			cfg.MTU, err = strconv.Atoi(value)
		case "interface.fwmark", "interface.table", "interface.saveconfig",
			"interface.preup", "interface.postup", "interface.predown", "interface.postdown":
		case "peer.publickey":
			p.publicKey, err = keyHex(value)
		case "peer.presharedkey":
			var psk string
			psk, err = keyHex(value)
			p.settings = append(p.settings, "preshared_key="+psk)
		case "peer.endpoint":
			var ep netip.AddrPort
			ep, err = resolveEndpoint(value)
			p.settings = append(p.settings, "endpoint="+ep.String())
		case "peer.allowedips":
			var prefixes []netip.Prefix
			prefixes, err = parsePrefixes(value)
			for _, prefix := range prefixes {
				p.settings = append(p.settings, "allowed_ip="+prefix.String())
			}
		case "peer.persistentkeepalive":
			if value != "off" {
				var secs int
				secs, err = strconv.Atoi(value)
				p.settings = append(p.settings, fmt.Sprintf("persistent_keepalive_interval=%d", secs))
			}
		default:
			err = fmt.Errorf("%w %q", errUnknownKey, key)
		}
		if err != nil {
			return nil, fmt.Errorf("line %d: %w", lineno, err)
		}
	}
	if privateKey == "" {
		return nil, errMissingPrivateKey
	}
	if len(cfg.Addresses) == 0 {
		return nil, errMissingAddress
	}

	lines := append([]string{"private_key=" + privateKey}, device...)
	for i, p := range peers {
		if p.publicKey == "" {
			return nil, fmt.Errorf("peer %d: %w", i+1, errMissingPublicKey)
		}
		lines = append(lines, "public_key="+p.publicKey)
		lines = append(lines, p.settings...)
	}
	cfg.UAPI = strings.Join(lines, "\n") + "\n"

	return cfg, nil
}

func keyHex(b64 string) (string, error) {
	b, err := base64.StdEncoding.DecodeString(b64)
	if err != nil || len(b) != 32 {
		return "", errInvalidKey
	}

	return hex.EncodeToString(b), nil
}

func resolveEndpoint(endpoint string) (netip.AddrPort, error) {
	addr, err := net.ResolveUDPAddr("udp", endpoint)
	if err != nil {
		return netip.AddrPort{}, err
	}

	ap := addr.AddrPort()

	return netip.AddrPortFrom(ap.Addr().Unmap(), ap.Port()), nil
}

func parsePrefixes(s string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for f := range strings.SplitSeq(s, ",") {
		f = strings.TrimSpace(f)
		if !strings.Contains(f, "/") {
			addr, err := netip.ParseAddr(f)
			if err != nil {
				return nil, err
			}
			out = append(out, netip.PrefixFrom(addr, addr.BitLen()))
			continue
		}

		prefix, err := netip.ParsePrefix(f)
		if err != nil {
			return nil, err
		}

		out = append(out, prefix)
	}

	return out, nil
}

func parsePort(s string) (int, error) {
	port, err := strconv.ParseUint(s, 10, 16)
	if err != nil {
		return 0, fmt.Errorf("invalid port %q", s)
	}

	return int(port), nil
}
