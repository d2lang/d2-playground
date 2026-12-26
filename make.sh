#!/bin/sh
set -eu
if [ ! -e "$(dirname "$0")/ci/sub/.git" ]; then
  set -x
  git submodule update --init
  set +x
fi
. "$(dirname "$0")/ci/sub/lib.sh"
cd "$(dirname "$0")"

job_parseflags "$@"
runjob_bg fmt ./ci/sub/bin/fmt.sh
runjob_bg lint ci_go_lint
runjob_bg build 'go build ./...'
runjob_bg test 'go test ./...'
ci_waitjobs
