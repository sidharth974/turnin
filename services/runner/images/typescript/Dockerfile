# Official node images ship no TypeScript compiler.
FROM node:20-alpine
RUN mkdir -p /opt/ts && cd /opt/ts && npm install --no-audit --no-fund typescript@5.5.4 @types/node@20.14.12 \
 && ln -s /opt/ts/node_modules/.bin/tsc /usr/local/bin/tsc
