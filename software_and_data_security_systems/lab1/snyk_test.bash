#!/usr/bin/env bash

# set -euo pipefail

snyk_exists() {
    if ! command -v snyk >/dev/null 2>&1; then
        echo "Snyk CLI is not installed."
        return 1
    fi
}

snyk_auth() {
    if ! snyk auth --check >/dev/null 2>&1; then
        echo "Not authenticated. Running snyk auth..."
        snyk auth
        if [ $? -ne 0 ]; then
            echo "Authentication failed."
            return 1
        fi
    fi
}

snyk_check() {
    snyk_exists || return 1
    snyk_auth || return 1
    echo "Running dependency scan..."
    snyk test

    echo ""
    echo "Running SAST scan..."
    snyk code test --include-ignores 

    echo ""
    echo "Snyk check complete."
}

snyk_docker() {
    snyk_exists || return 1
    snyk_auth || return 1

    if [ -f Dockerfile.snyk ]; then
        echo "Dockerfile detected. Building image..."

        image_name="snyk-temp-image"

        docker build -t "$image_name" -f Dockerfile.snyk . >/dev/null
        if [ $? -eq 0 ]; then
            echo "Running container scan..."
            snyk container test "$image_name" --file=Dockerfile.snyk
        else
            echo "Docker build failed. Skipping container scan."
        fi

        docker rmi "$image_name" >/dev/null 2>&1
    fi
}
