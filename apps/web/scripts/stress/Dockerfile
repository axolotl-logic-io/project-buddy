# The stress harness's runner image (scripts/stress.ts): the Playwright
# image whose browsers CI's lanes use, plus the tools of a GitHub
# ubuntu-latest runner that the lanes call. Docker and Compose start the
# test database server as CI does and serve the server tests that make
# servers of their own; jq, lsof and ss are read by the release scripts and
# the database scripts. pwuser runs the lanes, as a runner's user does.
ARG BASE=mcr.microsoft.com/playwright:v1.64.0-noble
FROM ${BASE}
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install --yes --no-install-recommends \
    docker.io docker-compose-v2 iptables iproute2 jq lsof unzip xz-utils \
  && rm -rf /var/lib/apt/lists/* \
  && usermod --append --groups docker pwuser
