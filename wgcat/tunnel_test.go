package main

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net"
	"net/netip"
	"strconv"
	"strings"
	"testing"
	"time"
)

func newKeyPair(t *testing.T) (priv, pub string) {
	t.Helper()

	k, err := ecdh.X25519().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}

	b64 := base64.StdEncoding.EncodeToString
	return b64(k.Bytes()), b64(k.PublicKey().Bytes())
}

func up(t *testing.T, config string) *Tunnel {
	t.Helper()

	cfg, err := ParseConfig(config)
	if err != nil {
		t.Fatal(err)
	}

	tun, err := Up(cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(tun.Close)

	return tun
}

func listenPort(t *Tunnel) (int, error) {
	state, err := t.dev.IpcGet()
	if err != nil {
		return 0, err
	}

	for line := range strings.Lines(state) {
		if v, ok := strings.CutPrefix(strings.TrimSpace(line), "listen_port="); ok {
			return strconv.Atoi(v)
		}
	}

	return 0, errors.New("no listen_port")
}

func tunnelPair(t *testing.T) (server, client *Tunnel) {
	t.Helper()
	serverPriv, serverPub := newKeyPair(t)
	clientPriv, clientPub := newKeyPair(t)

	server = up(t, fmt.Sprintf(`
[Interface]
PrivateKey = %s
Address = 10.99.0.1/24

[Peer]
PublicKey = %s
AllowedIPs = 10.99.0.2/32
`, serverPriv, clientPub))

	port, err := listenPort(server)
	if err != nil {
		t.Fatal(err)
	}

	client = up(t, fmt.Sprintf(`
[Interface]
PrivateKey = %s
Address = 10.99.0.2/24

[Peer]
AllowedIPs = 10.99.0.0/24
Endpoint = 127.0.0.1:%d
PublicKey = %s
`, clientPriv, port, serverPub))

	return server, client
}

func TestCat_HalfClose(t *testing.T) {
	server, client := tunnelPair(t)

	ln, err := server.Net.ListenTCPAddrPort(netip.MustParseAddrPort("10.99.0.1:7"))
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	go func() {
		c, err := ln.Accept()
		if err != nil {
			return
		}
		defer c.Close()
		data, _ := io.ReadAll(c)
		_, _ = c.Write(bytes.ToUpper(data))
	}()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	conn, err := client.Net.DialContext(ctx, "tcp", "10.99.0.1:7")
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if err := conn.SetDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatal(err)
	}

	var out bytes.Buffer
	if err := Cat(ctx, conn, strings.NewReader("hello\n"), &out, 0); err != nil {
		t.Fatal(err)
	}
	if out.String() != "HELLO\n" {
		t.Fatalf("got %q", out.String())
	}
}

func TestCat_RemoteCloses(t *testing.T) {
	a, b := net.Pipe()
	go func() {
		_, _ = b.Write([]byte("bye\n"))
		b.Close()
	}()

	stdin, _ := io.Pipe()
	var out bytes.Buffer
	if err := Cat(context.Background(), a, stdin, &out, 0); err != nil {
		t.Fatal(err)
	}
	if out.String() != "bye\n" {
		t.Fatalf("got %q", out.String())
	}
}

func TestCat_Canceled(t *testing.T) {
	a, b := net.Pipe()
	defer b.Close()

	ctx, cancel := context.WithCancel(context.Background())
	time.AfterFunc(50*time.Millisecond, cancel)

	stdin, _ := io.Pipe()
	if err := Cat(ctx, a, stdin, io.Discard, 0); err != context.Canceled {
		t.Fatalf("got %v, want context.Canceled", err)
	}
}

func TestCat_Idle(t *testing.T) {
	a, b := net.Pipe()
	defer b.Close()
	go func() {
		_, _ = b.Write([]byte("one"))
		time.Sleep(50 * time.Millisecond)
		_, _ = b.Write([]byte("two"))
	}()

	stdin, _ := io.Pipe()
	var out bytes.Buffer
	start := time.Now()
	if err := Cat(context.Background(), a, stdin, &out, 200*time.Millisecond); err != nil {
		t.Fatal(err)
	}

	if d := time.Since(start); d < 250*time.Millisecond || d > 5*time.Second {
		t.Fatalf("returned after %v, want about 250ms", d)
	}

	if out.String() != "onetwo" {
		t.Fatalf("got %q", out.String())
	}
}
