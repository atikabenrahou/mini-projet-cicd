#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <image> <40-character-commit-sha>" >&2
  exit 2
fi

image="$1"
tag="$2"
if [[ ! "$tag" =~ ^[0-9a-f]{40}$ ]]; then
  echo "The image tag must be a full 40-character lowercase commit SHA." >&2
  exit 2
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required on the deployment machine." >&2
  exit 1
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required on the deployment machine." >&2
  exit 1
fi

container_name="mini-ci-cd-api"
previous_name="${container_name}-previous"
requested_image="${image}:${tag}"

if docker container inspect "$previous_name" >/dev/null 2>&1; then
  echo "A previous deployment container already exists; inspect it before retrying." >&2
  exit 1
fi

echo "Downloading ${requested_image}"
docker pull "$requested_image"

previous_exists=false
previous_was_running=false
if docker container inspect "$container_name" >/dev/null 2>&1; then
  previous_exists=true
  if [[ "$(docker inspect --format '{{.State.Running}}' "$container_name")" == "true" ]]; then
    previous_was_running=true
    docker stop "$container_name"
  fi
  docker rename "$container_name" "$previous_name"
fi

restore_previous() {
  local failed=false

  if docker container inspect "$container_name" >/dev/null 2>&1; then
    docker rm -f "$container_name" >/dev/null || failed=true
  fi
  if [[ "$previous_exists" == "true" ]] &&
    docker container inspect "$previous_name" >/dev/null 2>&1; then
    docker rename "$previous_name" "$container_name" || failed=true
    if [[ "$previous_was_running" == "true" ]]; then
      docker start "$container_name" >/dev/null || failed=true
    fi
  fi

  if [[ "$failed" == "true" ]]; then
    echo "Rollback was not fully successful; inspect the containers on this machine." >&2
  else
    echo "Previous deployment restored."
  fi
}

deployment_failed() {
  echo "$1" >&2
  restore_previous
  exit 1
}

echo "Starting ${requested_image}"
if ! docker run --detach \
  --name "$container_name" \
  --restart unless-stopped \
  --publish 3000:3000 \
  "$requested_image"; then
  deployment_failed "Could not start the requested image."
fi

health_http="000"
for attempt in {1..30}; do
  health_http="$(curl --silent --output /dev/null --write-out '%{http_code}' \
    --max-time 2 http://127.0.0.1:3000/api/health 2>/dev/null || true)"
  if [[ "$health_http" == "200" ]]; then
    break
  fi
  sleep 1
done
echo "Health HTTP: ${health_http}"
if [[ "$health_http" != "200" ]]; then
  deployment_failed "Health check did not return HTTP 200."
fi

health_body="$(curl --silent --show-error --max-time 5 \
  http://127.0.0.1:3000/api/health || true)"
echo "Health response: ${health_body}"
if [[ "$health_body" != '{"status":"ok"}' ]]; then
  deployment_failed "Health response body was not the expected JSON."
fi

version_body="$(curl --silent --show-error --max-time 5 \
  http://127.0.0.1:3000/api/version || true)"
echo "Version response: ${version_body}"
if [[ "$version_body" != "{\"version\":\"${tag}\"}" ]]; then
  deployment_failed "Version response did not match the requested tag ${tag}."
fi

if [[ "$previous_exists" == "true" ]]; then
  docker rm "$previous_name" >/dev/null
fi

echo "Deployment succeeded: ${requested_image}"
