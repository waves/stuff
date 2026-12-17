package main

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net"
	"sync/atomic"
	"time"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"
)

type Tunnel struct {
	dev *device.Device
	Net *netstack.Net
}

func Up(cfg *Config) (*Tunnel, error) {
	tdev, tnet, err := netstack.CreateNetTUN(cfg.Addresses, cfg.DNS, cfg.MTU)
	if err != nil {
		return nil, fmt.Errorf("creating netstack: %w", err)
	}

	logger := &device.Logger{
		Verbosef: func(format string, args ...any) {
			slog.Debug(fmt.Sprintf(format, args...), "component", "wireguard")
		},
		Errorf: func(format string, args ...any) {
			slog.Error(fmt.Sprintf(format, args...), "component", "wireguard")
		},
	}
	dev := device.NewDevice(tdev, conn.NewDefaultBind(), logger)

	if err := dev.IpcSet(cfg.UAPI); err != nil {
		dev.Close()
		return nil, fmt.Errorf("configuring device: %w", err)
	}

	if err := dev.Up(); err != nil {
		dev.Close()
		return nil, fmt.Errorf("bringing device up: %w", err)
	}

	return &Tunnel{dev: dev, Net: tnet}, nil
}

func (t *Tunnel) Close() {
	t.dev.Close()
}

func Cat(ctx context.Context, conn net.Conn, in io.Reader, out io.Writer, idle time.Duration) error {
	stop := context.AfterFunc(ctx, func() { conn.Close() })
	defer stop()

	var idled atomic.Bool
	touch := func() {}
	if idle > 0 {
		timer := time.AfterFunc(idle, func() {
			idled.Store(true)
			conn.Close()
		})
		defer timer.Stop()
		touch = func() { timer.Reset(idle) }
	}

	go func() {
		_, err := io.Copy(conn, activityReader{in, touch})
		if err == nil {
			if cw, ok := conn.(interface{ CloseWrite() error }); ok {
				err = cw.CloseWrite()
			}
		}
		if err != nil {
			slog.Debug("Send failed", "error", err)
		}
	}()

	_, err := io.Copy(activityWriter{out, touch}, conn)
	switch {
	case ctx.Err() != nil:
		return ctx.Err()
	case idled.Load():
		return nil
	}

	return err
}

type activityReader struct {
	r     io.Reader
	touch func()
}

func (a activityReader) Read(p []byte) (int, error) {
	n, err := a.r.Read(p)
	if n > 0 {
		a.touch()
	}
	return n, err
}

type activityWriter struct {
	w     io.Writer
	touch func()
}

func (a activityWriter) Write(p []byte) (int, error) {
	a.touch()
	return a.w.Write(p)
}
