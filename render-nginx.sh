#!/bin/sh
set -eu

case "${API_PORT}" in
    ''|*[!0-9]*)
        echo "API_PORT debe ser un puerto numérico entre 1 y 65535." >&2
        exit 1
        ;;
esac
if [ "$API_PORT" -lt 1 ] || [ "$API_PORT" -gt 65535 ]; then
    echo "API_PORT debe ser un puerto numérico entre 1 y 65535." >&2
    exit 1
fi

envsubst '${API_PORT}' < /etc/nginx/default.conf.template > /etc/nginx/conf.d/default.conf
