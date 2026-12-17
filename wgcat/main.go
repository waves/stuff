package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
)

const (
	usage = `wgcat [-f config] [-u] [-v] [-w timeout] hostname port`
	help  = `
wgcat is netcat for WireGuard. It brings up a userspace WireGuard tunnel and
forwards TCP/UDP traffic through it.

Flags:
	-f config
		WireGuard configuration file in wg-quick format. Hook keys, such
		as PostUp, are ignored. The default is the value of WGCAT_CONFIG.
` + keychainHelp + `
	-u
		Use UDP instead of TCP.

	-v
		Report successful connections on standard error.

	-w timeout
		Cloes the connection if it can't be established or is idle for
		timeout seconds. The default is to wait indefinitely.

Environment Variables:

	WGCAT_CONFIG
		The configuration file when -f is not given.

	WGCAT_LOG
		The log level: error, warn, info, or debug. The default is "warn".

`
)

var (
	errMissingHostnameAndPort = errors.New("missing hostname and port")
	errMissingPort            = errors.New("missing port")
	errNoConfig               = errors.New("no configuration file")
)

type options struct {
	config  string
	network string
	verbose bool
	timeout time.Duration
}

func main() {
	fs := flag.NewFlagSet("wgcat", flag.ContinueOnError)
	fs.SetOutput(io.Discard)

	var opts options
	fs.StringVar(&opts.config, "f", os.Getenv("WGCAT_CONFIG"), "WireGuard configuration file")
	udp := fs.Bool("u", false, "UDP")
	fs.BoolVar(&opts.verbose, "v", false, "verbose")
	fs.DurationVar(&opts.timeout, "w", 0, "connect and idle timeout")
	showHelp := fs.Bool("h", false, "show help")

	err := fs.Parse(os.Args[1:])
	if err == nil && !*showHelp {
		switch {
		case fs.NArg() == 0:
			err = errMissingHostnameAndPort
		case fs.NArg() == 1:
			err = errMissingPort
		case fs.NArg() > 2:
			err = fmt.Errorf("unexpected argument: %q", fs.Arg(2))
		case opts.config == "":
			err = errNoConfig
		default:
			_, err = parsePort(fs.Arg(1))
		}
	}
	if err != nil {
		fmt.Fprintf(
			os.Stderr,
			"%v\n\nusage: %s\n\nRun 'wgcat -h' for more information.\n",
			err,
			usage,
		)
		os.Exit(2)
	}

	if *showHelp {
		fmt.Fprint(os.Stderr, help)
		os.Exit(0)
	}

	level := slog.LevelWarn
	if lvl, ok := os.LookupEnv("WGCAT_LOG"); ok {
		if err := level.UnmarshalText([]byte(lvl)); err != nil {
			fmt.Fprintf(os.Stderr, "wgcat: invalid log level in WGCAT_LOG: %v\n", err)
			os.Exit(2)
		}
	}
	initLogger(level)

	opts.network = "tcp"
	if *udp {
		opts.network = "udp"
	}

	ctx, stop := signal.NotifyContext(
		context.Background(), os.Interrupt, syscall.SIGTERM,
	)
	defer stop()

	if err := run(ctx, opts, fs.Arg(0), fs.Arg(1)); err != nil {
		if !errors.Is(err, context.Canceled) {
			fmt.Fprintf(os.Stderr, "wgcat: %v\n", err)
		}
		os.Exit(1)
	}
}

func run(ctx context.Context, opts options, host, port string) error {
	cfg, err := loadConfig(ctx, opts.config)
	if err != nil {
		return err
	}

	tun, err := Up(cfg)
	if err != nil {
		return err
	}
	defer tun.Close()

	dialCtx := ctx
	if opts.timeout > 0 {
		var cancel context.CancelFunc
		dialCtx, cancel = context.WithTimeout(ctx, opts.timeout)
		defer cancel()
	}
	addr := net.JoinHostPort(host, port)
	conn, err := tun.Net.DialContext(dialCtx, opts.network, addr)
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if errors.Is(err, context.DeadlineExceeded) {
			return fmt.Errorf("connect %s %s: timed out after %v", opts.network, addr, opts.timeout)
		}
		return err
	}
	defer conn.Close()

	if opts.verbose {
		fmt.Fprintf(os.Stderr, "Connection to %s %s port [%s/*] succeeded!\n", host, port, opts.network)
	}

	return Cat(ctx, conn, os.Stdin, os.Stdout, opts.timeout)
}

func loadConfig(ctx context.Context, path string) (*Config, error) {
	var raw []byte
	var err error
	if service, ok := strings.CutPrefix(path, "keychain:"); ok {
		raw, err = readKeychain(ctx, service)
	} else {
		raw, err = os.ReadFile(path)
	}
	if err != nil {
		return nil, err
	}

	cfg, err := ParseConfig(string(raw))
	if err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}

	return cfg, nil
}

func initLogger(level slog.Level) {
	textHandler := slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: level})
	slog.SetDefault(slog.New(textHandler))
}
