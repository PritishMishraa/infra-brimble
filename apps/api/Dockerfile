# syntax=docker/dockerfile:1.7
FROM oven/bun:1

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        git \
        curl \
        ca-certificates \
        tar \
        unzip \
        tini \
    && rm -rf /var/lib/apt/lists/*

ARG DOCKER_CLI_VERSION=27.4.0
RUN ARCH="$(uname -m)" \
    && curl -fsSL "https://download.docker.com/linux/static/stable/${ARCH}/docker-${DOCKER_CLI_VERSION}.tgz" \
         | tar -xzC /usr/local/bin --strip-components=1 docker/docker \
    && docker --version

RUN curl -sSL https://railpack.com/install.sh | bash -s -- --bin-dir /usr/local/bin \
    && railpack --version

WORKDIR /app

COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/

RUN bun install

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

WORKDIR /app/apps/api

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    BUILDS_DIR=/builds \
    UPLOADS_DIR=/data/uploads

EXPOSE 3000

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "run", "src/index.ts"]
