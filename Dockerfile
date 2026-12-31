FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
COPY vendor ./vendor
COPY cmd ./cmd
COPY internal ./internal
# Dependencies are vendored: the build needs no network.
RUN CGO_ENABLED=0 GOFLAGS=-mod=vendor go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

FROM scratch
COPY --from=build /out/server /server
COPY web/index.html web/style.css web/icon.svg web/wasm_exec.js web/sim.wasm* web/config.js /web/
COPY web/js /web/js
COPY web/data /web/data
COPY LICENSE web/LICENSES.txt /
USER 65532:65532
EXPOSE 8080
# The server sets GOMEMLIMIT to 80% of the container's memory limit by itself.
HEALTHCHECK --interval=10s --timeout=3s CMD ["/server", "-healthcheck"]
ENTRYPOINT ["/server"]
