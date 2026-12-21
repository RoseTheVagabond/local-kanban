FROM node:22-alpine
WORKDIR /app
# Copy package files first: Docker caches layers, so deps only reinstall when these change
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
EXPOSE 3000
CMD ["node", "src/server.js"]
