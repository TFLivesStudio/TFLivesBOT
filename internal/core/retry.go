package core

import (
	"context"
	"errors"
	"net"
	"strings"
	"time"
)

type RetryOptions struct {
	Retries   int
	BaseDelay time.Duration
	MaxDelay  time.Duration
	Scope     string
}

func IsTransientError(err error) bool {
	if err == nil {
		return false
	}
	var netErr net.Error
	if errors.As(err, &netErr) {
		return true
	}
	msg := strings.ToLower(err.Error())
	for _, needle := range []string{"429", "500", "502", "503", "504", "timeout", "connection reset", "eof", "temporarily unavailable"} {
		if strings.Contains(msg, needle) {
			return true
		}
	}
	return false
}

func WithRetry(ctx context.Context, opts RetryOptions, fn func() error) error {
	retries := opts.Retries
	if retries <= 0 {
		retries = 3
	}
	base := opts.BaseDelay
	if base <= 0 {
		base = 500 * time.Millisecond
	}
	maxDelay := opts.MaxDelay
	if maxDelay <= 0 {
		maxDelay = 8 * time.Second
	}
	scope := opts.Scope
	if scope == "" {
		scope = "retry"
	}

	var err error
	for attempt := 0; attempt <= retries; attempt++ {
		err = fn()
		if err == nil {
			return nil
		}
		if attempt >= retries || !IsTransientError(err) {
			return err
		}
		delay := base * time.Duration(1<<attempt)
		if delay > maxDelay {
			delay = maxDelay
		}
		LogWarn(scope, "Error transitorio (%v). Reintento %d/%d en %s.", err, attempt+1, retries, delay)
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return err
}
