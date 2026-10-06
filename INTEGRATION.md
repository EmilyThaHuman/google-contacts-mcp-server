# Google Contacts MCP Server Integration Guide

This guide provides step-by-step instructions for integrating the Google Contacts MCP Server with your application.

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Setup](#setup)
4. [Backend Integration](#backend-integration)
5. [Frontend Integration](#frontend-integration)
6. [Authentication Flow](#authentication-flow)
7. [Tool Usage](#tool-usage)
8. [Error Handling](#error-handling)
9. [Best Practices](#best-practices)
10. [Troubleshooting](#troubleshooting)

## Overview

The Google Contacts MCP Server provides a standardized way to interact with Google Contacts API through the Model Context Protocol (MCP). It handles OAuth authentication, token management, and provides tools for contact management.

### Architecture

```
┌─────────────┐      ┌──────────────────┐      ┌─────────────────┐
│   Frontend  │◄────►│  MCP Server      │◄────►│  Google People  │
│             │      │  (Port 3003)     │      │      API        │
└─────────────┘      └──────────────────┘      └─────────────────┘
      │                      │
      │                      │
      └──────────────────────┘
         OAuth Flow
```

## Prerequisites

- Node.js 18+ installed
- Google Cloud Project with People API enabled
- OAuth 2.0 credentials from Google Cloud Console
- Frontend application (React, Vue, etc.)
- Backend API server (optional, for token storage)

## Setup

### 1. Google Cloud Configuration

**Enable People API:**
```bash
1. Go to https://console.cloud.google.com/
2. Select or create a project
3. Navigate to "APIs & Services" → "Library"
4. Search for "People API"
5. Click "Enable"
```

**Create OAuth Credentials:**
```bash
1. Go to "APIs & Services" → "Credentials"
2. Click "Create Credentials" → "OAuth 2.0 Client ID"
3. Choose "Web application"
4. Add Authorized redirect URIs:
   - http://localhost:3003/oauth/callback (development)
   - https://your-domain.com/oauth/callback (production)
5. Save Client ID and Client Secret
```

**Configure OAuth Consent Screen:**
```bash
1. Go to "OAuth consent screen"
2. Choose "External" user type
3. Fill in application information
4. Add scopes:
   - https://www.googleapis.com/auth/contacts.readonly
   - https://www.googleapis.com/auth/contacts
5. Add test users (for development)
6. Submit for verification (for production)
```

### 2. MCP Server Setup

**Install and Configure:**
```bash
# Clone repository
git clone <repository-url>
cd google-contacts-mcp-server

# Install dependencies
npm install

# Configure environment
cp env.example .env
```

**Edit .env:**
```env
PORT=3003
NODE_ENV=development
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:3003/oauth/callback
FRONTEND_URL=http://localhost:5173
```

**Start Server:**
```bash
# Development
npm run dev

# Production
npm run build
npm start
```

## Backend Integration

### Option A: Direct Integration (Simple)

For simple applications, store tokens in the MCP server's memory:

```typescript
// No backend required - tokens stored in MCP server
// This is suitable for development or single-user applications
```

### Option B: Database Integration (Recommended)

For production applications, store tokens in your backend database:

**1. Database Schema:**
```sql
CREATE TABLE oauth_tokens (
  user_id VARCHAR(255) PRIMARY KEY,
  provider VARCHAR(50) NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**2. Backend API Endpoints:**

```typescript
// routes/auth/google-contacts.js
import { Router } from 'express';
import { google } from 'googleapis';

const router = Router();

// Exchange code for tokens
router.post('/callback', async (req, res) => {
  try {
    const { code } = req.body;
    
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      'postmessage'
    );
    
    const { tokens } = await oauth2Client.getToken(code);
    
    // Store tokens in database
    await db.upsertOAuthTokens({
      userId: req.user.id,
      provider: 'google_contacts',
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: new Date(tokens.expiry_date),
    });
    
    res.json({
      accessToken: tokens.access_token,
      expiresIn: tokens.expiry_date - Date.now(),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Refresh token
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      'postmessage'
    );
    
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    const { credentials } = await oauth2Client.refreshAccessToken();
    
    // Update tokens in database
    await db.updateOAuthTokens(req.user.id, {
      accessToken: credentials.access_token,
      expiresAt: new Date(credentials.expiry_date),
    });
    
    res.json({
      accessToken: credentials.access_token,
      expiresIn: credentials.expiry_date - Date.now(),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
```

## Frontend Integration

### 1. OAuth Authentication Component

```typescript
// components/GoogleContactsAuth.tsx
import { useEffect, useState } from 'react';

export function GoogleContactsAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleConnect = async () => {
    try {
      setIsLoading(true);
      
      // Load Google Identity Services
      const google = window.google;
      
      const client = google.accounts.oauth2.initCodeClient({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        scope: 'https://www.googleapis.com/auth/contacts',
        ux_mode: 'popup',
        callback: async (response: any) => {
          if (response.code) {
            // Send code to your backend
            const result = await fetch('/api/auth/google-contacts/callback', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ code: response.code }),
            });
            
            if (result.ok) {
              const tokens = await result.json();
              
              // Store tokens in MCP server
              await fetch('http://localhost:3003/oauth/callback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  code: response.code,
                  state: userId, // Your user ID
                }),
              });
              
              setIsAuthenticated(true);
            }
          }
        },
      });
      
      client.requestCode();
    } catch (error) {
      console.error('Authentication failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      {!isAuthenticated ? (
        <button onClick={handleConnect} disabled={isLoading}>
          {isLoading ? 'Connecting...' : 'Connect Google Contacts'}
        </button>
      ) : (
        <div>✓ Connected to Google Contacts</div>
      )}
    </div>
  );
}
```

### 2. MCP Client Integration

```typescript
// lib/mcp-client.ts
import { MCPClient } from '@modelcontextprotocol/sdk/client';

export class ContactsMCPClient {
  private client: MCPClient;
  private userId: string;

  constructor(userId: string) {
    this.userId = userId;
    this.client = new MCPClient({
      serverUrl: 'http://localhost:3003/mcp',
      transport: 'streamable-http',
    });
  }

  async connect() {
    await this.client.connect();
  }

  async listContacts(query?: string, maxResults = 100) {
    return await this.client.callTool('google_contacts_list', {
      userId: this.userId,
      query,
      maxResults,
    });
  }

  async getContact(resourceName: string) {
    return await this.client.callTool('google_contacts_get', {
      userId: this.userId,
      resourceName,
    });
  }

  async createContact(data: {
    givenName?: string;
    familyName?: string;
    emailAddresses?: string[];
    phoneNumbers?: string[];
  }) {
    return await this.client.callTool('google_contacts_create', {
      userId: this.userId,
      ...data,
    });
  }

  async updateContact(
    resourceName: string,
    data: any,
    updateFields: string[]
  ) {
    return await this.client.callTool('google_contacts_update', {
      userId: this.userId,
      resourceName,
      updatePersonFields: updateFields,
      ...data,
    });
  }

  async deleteContact(resourceName: string) {
    return await this.client.callTool('google_contacts_delete', {
      userId: this.userId,
      resourceName,
    });
  }

  async listContactGroups() {
    return await this.client.callTool('google_contacts_groups', {
      userId: this.userId,
    });
  }
}
```

### 3. React Hook Example

```typescript
// hooks/useGoogleContacts.ts
import { useState, useEffect } from 'react';
import { ContactsMCPClient } from '../lib/mcp-client';

export function useGoogleContacts(userId: string) {
  const [client, setClient] = useState<ContactsMCPClient | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const initClient = async () => {
      const mcpClient = new ContactsMCPClient(userId);
      await mcpClient.connect();
      setClient(mcpClient);
      setIsConnected(true);
    };

    if (userId) {
      initClient();
    }
  }, [userId]);

  const listContacts = async (query?: string) => {
    if (!client) throw new Error('Client not initialized');
    return await client.listContacts(query);
  };

  const createContact = async (data: any) => {
    if (!client) throw new Error('Client not initialized');
    return await client.createContact(data);
  };

  return {
    isConnected,
    listContacts,
    createContact,
    // ... other methods
  };
}
```

## Authentication Flow

### Complete Flow Diagram

```
┌─────────┐                ┌──────────┐              ┌────────────┐         ┌────────────┐
│ Frontend│                │ Backend  │              │ MCP Server │         │   Google   │
└────┬────┘                └─────┬────┘              └──────┬─────┘         └──────┬─────┘
     │                           │                          │                      │
     │ 1. Click "Connect"        │                          │                      │
     ├──────────────────────────►│                          │                      │
     │                           │                          │                      │
     │ 2. Init OAuth Flow        │                          │                      │
     ├───────────────────────────┼──────────────────────────┼─────────────────────►│
     │                           │                          │                      │
     │ 3. User Authorizes        │                          │                      │
     │◄──────────────────────────┼──────────────────────────┼──────────────────────┤
     │                           │                          │                      │
     │ 4. Send Auth Code         │                          │                      │
     ├──────────────────────────►│                          │                      │
     │                           │                          │                      │
     │                           │ 5. Exchange Code         │                      │
     │                           ├─────────────────────────►│                      │
     │                           │                          │                      │
     │                           │                          │ 6. Get Tokens        │
     │                           │                          ├─────────────────────►│
     │                           │                          │                      │
     │                           │                          │ 7. Return Tokens     │
     │                           │                          │◄─────────────────────┤
     │                           │                          │                      │
     │                           │ 8. Store Tokens          │                      │
     │                           │◄─────────────────────────┤                      │
     │                           │                          │                      │
     │ 9. Authentication Success │                          │                      │
     │◄──────────────────────────┤                          │                      │
     │                           │                          │                      │
```

## Tool Usage

### List Contacts

```typescript
// Get all contacts
const contacts = await client.listContacts();

// Search contacts
const results = await client.listContacts('john');

// With options
const contacts = await client.listContacts('', 50);
```

### Get Contact

```typescript
const contact = await client.getContact('people/c1234567890');
console.log(contact.displayName);
console.log(contact.emailAddresses);
```

### Create Contact

```typescript
const newContact = await client.createContact({
  givenName: 'John',
  familyName: 'Doe',
  emailAddresses: ['john@example.com'],
  phoneNumbers: ['555-1234'],
  organizations: [{
    name: 'Acme Corp',
    title: 'Software Engineer',
  }],
});
```

### Update Contact

```typescript
await client.updateContact(
  'people/c1234567890',
  {
    givenName: 'Jane',
    emailAddresses: ['jane@example.com'],
  },
  ['names', 'emailAddresses']
);
```

### Delete Contact

```typescript
await client.deleteContact('people/c1234567890');
```

## Error Handling

### Common Error Scenarios

```typescript
try {
  const contacts = await client.listContacts();
} catch (error) {
  if (error.code === 401) {
    // Authentication required
    console.error('Please authenticate with Google Contacts');
    // Redirect to auth flow
  } else if (error.code === 403) {
    // Insufficient permissions
    console.error('Insufficient permissions');
  } else if (error.code === 404) {
    // Contact not found
    console.error('Contact not found');
  } else {
    // Other errors
    console.error('An error occurred:', error.message);
  }
}
```

### Token Refresh

```typescript
async function ensureValidToken(userId: string) {
  const tokens = await getStoredTokens(userId);
  
  if (tokens.expiresAt < new Date()) {
    // Token expired, refresh it
    const response = await fetch('http://localhost:3003/oauth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        refreshToken: tokens.refreshToken,
      }),
    });
    
    const newTokens = await response.json();
    await updateStoredTokens(userId, newTokens);
  }
}
```

## Best Practices

### 1. Token Storage

- **Development**: Store in MCP server memory
- **Production**: Store in secure database
- **Never**: Store in localStorage or sessionStorage

### 2. Error Handling

- Always wrap API calls in try-catch
- Provide user-friendly error messages
- Implement retry logic for transient errors

### 3. Rate Limiting

- Implement request throttling
- Cache contact lists when possible
- Use batch operations for multiple updates

### 4. Security

- Use HTTPS in production
- Validate all user inputs
- Implement CSRF protection
- Rotate credentials regularly

### 5. User Experience

- Show loading states
- Provide connection status indicators
- Cache data for offline access
- Implement search debouncing

## Troubleshooting

### Issue: OAuth Callback Not Working

**Solution:**
1. Check redirect URI matches exactly in Google Console
2. Verify CORS settings allow frontend origin
3. Ensure OAuth consent screen is configured

### Issue: 401 Unauthorized Errors

**Solution:**
1. Verify tokens are being stored correctly
2. Check token expiration
3. Implement token refresh logic
4. Verify scopes match required permissions

### Issue: MCP Server Connection Failed

**Solution:**
1. Verify server is running on correct port
2. Check firewall settings
3. Verify CORS configuration
4. Check network connectivity

### Issue: Contacts Not Appearing

**Solution:**
1. Verify user has contacts in Google Contacts
2. Check search query syntax
3. Verify required scopes are granted
4. Check API quotas in Google Console

## Production Deployment

### Environment Variables

```env
NODE_ENV=production
PORT=3003
GOOGLE_CLIENT_ID=your_production_client_id
GOOGLE_CLIENT_SECRET=your_production_client_secret
GOOGLE_REDIRECT_URI=https://your-domain.com/oauth/callback
FRONTEND_URL=https://your-frontend.com
```

### Cloudflare Workers Deployment

```bash
# Create KV namespace
npm run kv:create

# Update wrangler.toml with namespace ID

# Deploy
npm run deploy
```

### Health Monitoring

```typescript
// Monitor endpoint
setInterval(async () => {
  const response = await fetch('http://localhost:3003/health');
  const health = await response.json();
  console.log('Server status:', health.status);
}, 60000);
```

## Support

For additional help:
- Review the main README.md
- Check Google People API documentation
- Open an issue on GitHub
- Review example implementations

## Next Steps

1. Complete OAuth setup in Google Cloud Console
2. Implement frontend authentication flow
3. Test all MCP tools
4. Set up production deployment
5. Implement error monitoring
6. Add analytics tracking







