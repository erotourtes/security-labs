#!/bin/env fish

cd ./node/secrets/
./gen.fish
cd -

docker compose up --build
