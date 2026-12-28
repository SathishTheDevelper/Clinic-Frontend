#!/bin/sh
# Local ClinicOS database, separate from the shop database. Port 27117.
cd "$(dirname "$0")/../.." || exit 1
MONGOD="${MONGOD:-../.mongo/bin/mongod}"; mkdir -p .data/mongo
exec "$MONGOD" --dbpath .data/mongo --port 27117 --bind_ip 127.0.0.1 --replSet clinicos --quiet
