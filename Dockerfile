FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

# Tauri system dependencies for Linux
RUN apt-get update && apt-get install -y \
    curl \
    build-essential \
    pkg-config \
    libssl-dev \
    libwebkit2gtk-4.1-dev \
    libgtk-3-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    patchelf \
    libx11-dev \
    libxdo-dev \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Node.js 20
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Rust stable toolchain
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable
ENV PATH="/root/.cargo/bin:$PATH"

WORKDIR /app

# Install npm deps first (cached layer, only invalidated when package.json changes)
COPY package*.json ./
RUN npm ci

# Copy source
COPY . .

EXPOSE 1420

CMD ["npm", "run", "tauri", "dev"]
