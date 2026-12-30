#!/bin/sh
# What the "setup" container of install/'s files does at each start: makes
# this Arena's passwords and its setup code if there are none yet, says the
# code in the log, and stops. Nothing it made is ever made again, so an
# update keeps them all.
set -eu
umask 077

arena=/secrets/arena
postgres=/secrets/postgres

# keep <file> <text>: whole or not at all, if the computer stops halfway.
keep() {
  rm -f "$1.new"
  printf '%s\n' "$2" > "$1.new"
  mv "$1.new" "$1"
}

random() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }

# The database's password, one copy for each side: neither can read the other's folder.
[ -s "$postgres/database-password" ] || keep "$postgres/database-password" "$(random)"
keep "$arena/database-password" "$(cat "$postgres/database-password")"

# The setup code first and the session secret last: with a session secret,
# this Arena has had its code, and Arena deletes a code once it is used.
if [ ! -s "$arena/session-secret" ]; then
  # No letter or number that looks like another.
  code=$(tr -dc 'A-HJ-NP-Z2-9' < /dev/urandom | head -c 12)
  keep "$arena/setup-code" "$(echo "$code" | sed 's/\(....\)\(....\)\(....\)/\1-\2-\3/')"
  keep "$arena/session-secret" "$(random)"
fi

# Each folder is its own program's: 70 is the postgres user in its image.
chown -R proxic:proxic "$arena"
chown -R 70:70 "$postgres"
chmod 700 "$arena" "$postgres"
# Only the folder: what is in it is Arena's already.
chown proxic:proxic /data

# Arena's program can write in its folder, and the Windows file passes on what
# is said here: only a code, whole and nothing else, is ever said.
c='[A-HJ-NP-Z2-9]'
code=$(head -c 100 "$arena/setup-code" 2>/dev/null || true)
case $code in
  $c$c$c$c-$c$c$c$c-$c$c$c$c)
    echo "Your setup code: $code"
    echo "Open Arena in your browser and enter it to make the first account."
    ;;
  *) echo "Proxic Arena is already set up." ;;
esac
