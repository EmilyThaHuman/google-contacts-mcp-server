#!/bin/bash

# Google Contacts MCP Server Quick Start Script

echo "🚀 Starting Google Contacts MCP Server..."
echo ""

# Check if .env exists
if [ ! -f .env ]; then
  echo "⚠️  .env file not found. Creating from env.example..."
  cp env.example .env
  echo "📝 Please edit .env with your Google OAuth credentials before continuing."
  echo ""
  exit 1
fi

# Check if node_modules exists
if [ ! -d node_modules ]; then
  echo "📦 Installing dependencies..."
  npm install
  echo ""
fi

# Check if dist exists
if [ ! -d dist ]; then
  echo "🔨 Building project..."
  npm run build
  echo ""
fi

# Start the server
echo "✅ Starting server..."
echo ""
npm run dev







