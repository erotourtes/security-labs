#!/bin/env fish

argparse 'n/node=' -- $argv

docker exec -it node_"$_flag_n" bash -c \
  "node ./dist/src/client.js"
