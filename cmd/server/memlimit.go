package main

import (
	"math"
	"os"
	"runtime/debug"
	"strconv"
	"strings"
)

// setMemoryLimit sets the Go soft memory limit to 80% of the container's memory. An explicit
// GOMEMLIMIT wins, and without a container limit the runtime default stays.
func setMemoryLimit() (limit int64, source string) {
	if os.Getenv("GOMEMLIMIT") != "" {
		return debug.SetMemoryLimit(-1), "GOMEMLIMIT"
	}
	for _, path := range []string{"/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"} {
		raw, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		if limit, ok := memoryLimitFrom(string(raw)); ok {
			debug.SetMemoryLimit(limit)
			return limit, "cgroup"
		}
	}
	return debug.SetMemoryLimit(-1), "default"
}

func memoryLimitFrom(raw string) (int64, bool) {
	n, err := strconv.ParseInt(strings.TrimSpace(raw), 10, 64)
	// cgroup v2 writes "max" and v1 a number near MaxInt64 when there is no limit.
	if err != nil || n <= 0 || n > math.MaxInt64/2 {
		return 0, false
	}
	return n / 10 * 8, true
}
