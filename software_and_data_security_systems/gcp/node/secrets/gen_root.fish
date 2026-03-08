#!/bin/env fish

cd ./node_a

set -l name rootCA

openssl genrsa -out $name.key 4096

openssl req -x509 -new -nodes -key $name.key -days 7 -sha256 -out $name.crt \
    -subj "/CN=$name/O=Lab"

