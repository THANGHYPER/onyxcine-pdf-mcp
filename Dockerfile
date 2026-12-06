FROM node:22-alpine
WORKDIR /app
COPY package.json README.md LICENSE ./
COPY bin ./bin
COPY workflows ./workflows
RUN chmod +x ./bin/mcp-server.mjs
ENTRYPOINT ["node", "/app/bin/mcp-server.mjs"]
