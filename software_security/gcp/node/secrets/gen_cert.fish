#!/usr/bin/env fish

# get_cert.fish
# Usage: get_cert.fish <node-name>
# Allowed node-name values: b, c, d

function _usage
    echo "Usage: (basename (status -f)) <node-name>"
    echo "Allowed values: b c d"
end

# Parse options: require exactly one non-option argument (the node name)
argparse --min-args=1 --max-args=1 'h/help' -- $argv; or exit 1

if set -q _flag_h
    _usage
    exit 0
end

set -l days 7
set -l name (string trim -- $argv[1])

set -l dir "node_$name"
set -l ca_dir "../node_a"

if not test -d $dir
    echo "Name is not allowed. Allowed values: b, c, d"
    exit 2
end

cd $dir

openssl genrsa -out $name.key 2048
openssl req -new -key $name.key -out $name.csr \
  -subj "/CN=$name.local/O=MyTLSLab"


openssl x509 -req \
  -in $name.csr \
  -CA $ca_dir/rootCA.crt -CAkey $ca_dir/rootCA.key \
  -CAcreateserial \
  -out $name.crt \
  -days $days -sha256

