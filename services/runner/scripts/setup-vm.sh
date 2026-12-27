#!/usr/bin/env bash
# One-shot bootstrap for a DEDICATED Ubuntu/Debian VM that will run the Turnin code runner.
# Run on the VM as a sudo-capable user:  bash setup-vm.sh
# It installs Docker, pulls the language images, creates .env with a fresh RUNNER_SECRET (printed once) and starts the service.
# Put a TLS reverse proxy (Caddy/nginx/Cloudflare Tunnel) in front of port 8080; never expose plain HTTP to the internet.
# Security: this VM runs untrusted student code in containers. Keep nothing else on it (no secrets, no other services).
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi
sudo mkdir -p /var/lib/turnin-runner && sudo chmod 755 /var/lib/turnin-runner

if [ ! -f .env ]; then
  cp .env.example .env
  secret="$(openssl rand -hex 32)"
  sed -i "s/^RUNNER_SECRET=.*/RUNNER_SECRET=${secret}/" .env
  sed -i "s/^DOCKER_GID=.*/DOCKER_GID=$(getent group docker | cut -d: -f3)/" .env 2>/dev/null || echo "DOCKER_GID=$(getent group docker | cut -d: -f3)" >> .env
  echo "RUNNER_SECRET generated (use it as TURNIN_RUNNER_SECRET when deploying the functions):"
  echo "  ${secret}"
fi

sg docker -c "bash scripts/pull-images.sh"
sg docker -c "docker compose up -d --build"
sleep 3
curl -fsS http://127.0.0.1:8080/health && echo && echo "Runner is up. Now add TLS in front and set TURNIN_RUNNER_URL to the public https URL."
