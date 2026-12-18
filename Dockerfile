FROM node:22-slim

WORKDIR /app

# Build tools in case any native addon needs compilation on Linux
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Copy workspace manifests only (omit Windows package-lock.json so Linux optional binaries install)
COPY package.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm install --include=dev

# Copy source and build client bundle
COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3001

CMD ["npm", "start"]
