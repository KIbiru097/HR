FROM node:24-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund --fetch-retries=0 --fetch-timeout=30000
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "run", "start"]
