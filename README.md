# Google Contacts MCP Server

A Model Context Protocol (MCP) server implementation for Google Contacts API, enabling AI assistants to interact with Google Contacts through OAuth 2.0 authentication.

## Features

- **Complete Google Contacts API Integration**
  - List contacts with search and filtering
  - Get individual contact details
  - Create new contacts
  - Update existing contacts
  - Delete contacts
  - List contact groups

- **OAuth 2.0 Authentication**
  - Secure Google OAuth flow
  - Automatic token refresh
  - Session management

- **MCP Protocol Support**
  - Streamable HTTP Server Transport
  - Multiple concurrent sessions
  - Tool-based operations

- **Production Ready**
  - TypeScript implementation
  - Comprehensive error handling
  - Request logging
  - CORS support
  - Health monitoring

## Prerequisites

- Node.js 18+ or compatible runtime
- Google Cloud Project with People API enabled
- Google OAuth 2.0 credentials (Client ID and Secret)

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd google-contacts-mcp-server
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp env.example .env
```

Edit `.env` and add your Google OAuth credentials:
```env
GOOGLE_CLIENT_ID=your_client_id_here
GOOGLE_CLIENT_SECRET=your_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:3003/oauth/callback
FRONTEND_URL=http://localhost:5173
```

## Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the **People API**
4. Go to "Credentials" → "Create Credentials" → "OAuth 2.0 Client ID"
5. Configure OAuth consent screen
6. Add authorized redirect URIs:
   - `http://localhost:3003/oauth/callback` (development)
   - Your production callback URL
7. Copy Client ID and Client Secret to `.env`

## Development

Start the development server with hot reload:
```bash
npm run dev
```

The server will start on `http://localhost:3003` (configurable via `PORT` env var).

## Building

Build TypeScript to JavaScript:
```bash
npm run build
```

Run the built version:
```bash
npm start
```

## API Endpoints

### Health Check
```
GET /health
```
Returns server status and version.

### OAuth Flow

**1. Get Authorization URL**
```
GET /oauth/authorize?userId=<user_id>&state=<state>
```

**2. OAuth Callback** (automatic)
```
GET /oauth/callback?code=<code>&state=<state>
```

**3. Refresh Token**
```
POST /oauth/refresh
Body: { userId: string, refreshToken: string }
```

**4. Disconnect**
```
POST /oauth/disconnect
Body: { userId: string }
```

### MCP Protocol

**Initialize Session**
```
POST /mcp
Content-Type: application/json
Body: MCP initialize request
```

**Tool Execution**
```
POST /mcp
Mcp-Session-Id: <session_id>
Body: MCP tool call request
```

**Session Notifications (SSE)**
```
GET /mcp
Mcp-Session-Id: <session_id>
```

## MCP Tools

### 1. google_contacts_list
List and search contacts.

**Input:**
- `userId` (required): User ID for authentication
- `query` (optional): Search query
- `maxResults` (optional): Max results (default: 100, max: 1000)
- `sortOrder` (optional): Sort order (default: LAST_MODIFIED_DESCENDING)

**Output:**
Array of contacts with details.

### 2. google_contacts_get
Get a specific contact by resource name.

**Input:**
- `userId` (required): User ID for authentication
- `resourceName` (required): Contact resource name (e.g., "people/c123456")

**Output:**
Contact details.

### 3. google_contacts_create
Create a new contact.

**Input:**
- `userId` (required): User ID for authentication
- `givenName` (optional): First name
- `familyName` (optional): Last name
- `emailAddresses` (optional): Array of email addresses
- `phoneNumbers` (optional): Array of phone numbers
- `organizations` (optional): Array of organizations

**Output:**
Created contact details.

### 4. google_contacts_update
Update an existing contact.

**Input:**
- `userId` (required): User ID for authentication
- `resourceName` (required): Contact resource name
- `updatePersonFields` (required): Fields to update (e.g., ["names", "emailAddresses"])
- Other fields to update

**Output:**
Updated contact details.

### 5. google_contacts_delete
Delete a contact.

**Input:**
- `userId` (required): User ID for authentication
- `resourceName` (required): Contact resource name

**Output:**
Success confirmation.

### 6. google_contacts_groups
List contact groups.

**Input:**
- `userId` (required): User ID for authentication

**Output:**
Array of contact groups.

## Usage Example

### JavaScript/TypeScript Client

```typescript
import { MCPClient } from '@modelcontextprotocol/sdk/client';

// Initialize MCP client
const client = new MCPClient({
  serverUrl: 'http://localhost:3003/mcp',
  transport: 'streamable-http',
});

// Connect to server
await client.connect();

// List contacts
const result = await client.callTool('google_contacts_list', {
  userId: 'user123',
  query: 'john',
  maxResults: 10,
});

console.log(result.contacts);
```

### Using with AI Assistants

This MCP server can be integrated with AI assistants that support the Model Context Protocol:

1. Configure the AI assistant with the MCP server URL
2. Authenticate users via OAuth flow
3. AI can use natural language to interact with contacts:
   - "Show me all my contacts"
   - "Create a contact for John Doe with email john@example.com"
   - "Update Jane's phone number to 555-1234"

## Deployment

### Cloudflare Workers

Deploy to Cloudflare Workers for production:

```bash
# Create KV namespace for sessions
npm run kv:create

# Update wrangler.toml with namespace ID

# Deploy
npm run deploy
```

### Traditional Hosting

Deploy the built server to any Node.js hosting platform:

1. Build: `npm run build`
2. Set environment variables
3. Start: `npm start`

## Configuration

Environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3003` |
| `NODE_ENV` | Environment | `development` |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | (required) |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | (required) |
| `GOOGLE_REDIRECT_URI` | OAuth callback URL | `http://localhost:3003/oauth/callback` |
| `FRONTEND_URL` | Frontend application URL | `http://localhost:5173` |

## Security

- OAuth tokens are stored in memory (session-based)
- For production, implement persistent storage (database or KV store)
- All endpoints support CORS with configurable origins
- Automatic token refresh when expired
- Secure OAuth 2.0 flow with state parameter

## Error Handling

The server provides comprehensive error messages:

- **400 Bad Request**: Invalid parameters or missing required fields
- **401 Unauthorized**: Authentication required or token expired
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Contact or resource not found
- **500 Internal Server Error**: Server-side errors

## Logging

Structured logging with different levels:
- `debug`: Request details (development only)
- `info`: General operations
- `warn`: Non-critical issues
- `error`: Critical errors with stack traces

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues, questions, or contributions:
- Open an issue on GitHub
- Check existing documentation
- Review the INTEGRATION.md guide

## Related Projects

- [Gmail MCP Server](https://github.com/your-org/gmail-mcp-server)
- [Model Context Protocol SDK](https://github.com/modelcontextprotocol/sdk)
- [Google People API](https://developers.google.com/people)








---

## Powered by ZeroTwo

This Google Contacts MCP connector is part of the [ZeroTwo AI platform](https://zerotwo.ai) — the all-in-one AI workspace that lets you search, create, and manage your Google Contacts through GPT-5, Claude, and Gemini.

| | |
|---|---|
| 🌐 **[ZeroTwo — All AI Models in One App](https://zerotwo.ai)** | Manage your Google Contacts with GPT-5, Claude, and Gemini — all in one place. |
| ✨ **[ZeroTwo Features](https://zerotwo.ai/features)** | AI contact management, email drafting, web search, and MCP-powered Google Workspace tools. |
| 🤖 **[AI Models — GPT-5, Claude & Gemini](https://zerotwo.ai/zerotwo-models)** | Use the world's best AI to organize contacts, find people, and draft outreach messages. |
| 🔌 **[ZeroTwo Connectors & Integrations](https://zerotwo.ai/connectors)** | Connect Google Contacts, Gmail, Google Calendar, and more to your AI workflow. |
| 💰 **[ZeroTwo Pricing](https://zerotwo.ai/pricing)** | One subscription that replaces ChatGPT Plus, Claude Pro, and Gemini Advanced. |
| 📝 **[ZeroTwo Blog](https://zerotwo.ai/blog)** | AI CRM tips, contact management guides, and ZeroTwo product updates. |
| 🚀 **[Try ZeroTwo Free](https://app.zerotwo.ai/auth/login)** | Let AI organize your contacts — get started free today. |

> **Built for ZeroTwo** — Use this Google Contacts MCP server with [ZeroTwo's AI connector system](https://zerotwo.ai/connectors) to search contacts, create new ones, and manage your Google People data through natural language.
