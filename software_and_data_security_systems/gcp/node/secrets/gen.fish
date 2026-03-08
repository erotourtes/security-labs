#!/bin/env fish


for dir in (fd -t d --max-depth 1 --min-depth 1)
    echo "Cleaning directory: $dir"
    fd . -t f $dir | xargs rm -f
end

./gen_root.fish

./gen_cert.fish a
./gen_cert.fish b
./gen_cert.fish c
./gen_cert.fish d
./gen_cert.fish e
