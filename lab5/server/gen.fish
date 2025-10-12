#!/bin/env fish

if not test -f ./secrets/private_key.pem.ignore
  openssl genpkey -algorithm RSA -out ./secrets/private_key.pem.ignore -pkeyopt rsa_keygen_bits:2048
end

if not test -f ./secrets/public_key.pem.ignore
  openssl rsa -pubout -in ./secrets/private_key.pem.ignore -out ./secrets/public_key.pem.ignore
end

