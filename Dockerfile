# Use official Node.js LTS image
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Copy package.json and package-lock.json if you have dependencies
# (here, we only need ws)
COPY package.json package-lock.json ./

# Install dependencies
RUN npm install --production

# Copy the script
COPY ws-load-test.js ./

# Environment variables can be used to configure the test
# Example: WSS_URL, NUM_CLIENTS, MESSAGE_INTERVAL_MS, STRESS_TEST_DURATION_SEC

# Run the script
CMD ["node", "ws-load-test.js"]
