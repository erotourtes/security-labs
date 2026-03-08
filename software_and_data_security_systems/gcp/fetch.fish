#!/bin/env fish

argparse 'n/node=' -- $argv

# set -l type echo
# set -l type broadcast
set -l type file

docker exec -it node_"$_flag_n" bash -c \
  "node ./dist/src/client.js --type='$type'"
