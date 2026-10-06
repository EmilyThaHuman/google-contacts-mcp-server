/**
 * Cloudflare Workers Entry Point for Google Contacts MCP Server
 * Implements MCP protocol with SSE support for ChatGPT integration
 */

import { google } from 'googleapis';
import { contactsTools } from './mcp/tools.js';

// Environment interface for Cloudflare Workers
interface Env {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REDIRECT_URI: string;
  FRONTEND_URL: string;
  BACKEND_API_URL?: string; // Optional: Backend API URL for token fallback
  MCP_SERVER_NAME: string;
  MCP_SERVER_VERSION: string;
  NODE_ENV: string;
  SESSIONS: KVNamespace;
}

// Session data structure
interface SessionData {
  userId: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  createdAt: string;
}

// OAuth token structure
interface OAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

// Google Contacts Client for Cloudflare Workers
class ContactsClientWorker {
  private accessToken: string;
  private env: Env;

  constructor(accessToken: string, env: Env) {
    this.accessToken = accessToken;
    this.env = env;
  }

  private getClient() {
    const oauth2Client = new google.auth.OAuth2(
      this.env.GOOGLE_CLIENT_ID,
      this.env.GOOGLE_CLIENT_SECRET,
      this.env.GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials({
      access_token: this.accessToken,
    });

    return google.people({ version: 'v1', auth: oauth2Client });
  }

  private parseContact(person: any) {
    const getName = (names: any[]) => {
      if (!names || names.length === 0) return { displayName: 'Unknown' };
      const name = names[0];
      return {
        displayName: name.displayName || 'Unknown',
        givenName: name.givenName || '',
        familyName: name.familyName || '',
      };
    };

    const getEmails = (emailAddresses: any[]) => {
      if (!emailAddresses) return [];
      return emailAddresses.map((email) => ({
        value: email.value,
        type: email.type || 'other',
      }));
    };

    const getPhones = (phoneNumbers: any[]) => {
      if (!phoneNumbers) return [];
      return phoneNumbers.map((phone) => ({
        value: phone.value,
        type: phone.type || 'other',
      }));
    };

    const getOrganizations = (organizations: any[]) => {
      if (!organizations) return [];
      return organizations.map((org) => ({
        name: org.name || '',
        title: org.title || '',
        department: org.department || '',
      }));
    };

    const name = getName(person.names);

    return {
      resourceName: person.resourceName,
      etag: person.etag,
      displayName: name.displayName,
      givenName: name.givenName,
      familyName: name.familyName,
      emailAddresses: getEmails(person.emailAddresses),
      phoneNumbers: getPhones(person.phoneNumbers),
      organizations: getOrganizations(person.organizations),
      photo: person.photos?.[0]?.url || undefined,
    };
  }

  async listContacts(options: {
    query?: string;
    maxResults?: number;
    sortOrder?: string;
  } = {}) {
    const peopleApi = this.getClient();
    const {
      query = '',
      maxResults = 100,
      sortOrder = 'LAST_MODIFIED_DESCENDING',
    } = options;

    const requestParams: any = {
      resourceName: 'people/me',
      pageSize: Math.min(Math.max(1, maxResults), 1000),
      personFields: 'names,emailAddresses,phoneNumbers,organizations,photos',
      sortOrder,
    };

    if (query) {
      requestParams.query = query;
    }

    const response = await peopleApi.people.connections.list(requestParams);
    const connections = response.data.connections || [];

    if (connections.length === 0) {
      return { contacts: [], nextPageToken: undefined };
    }

    const contacts = connections.map((person) => this.parseContact(person));
    return {
      contacts,
      nextPageToken: response.data.nextPageToken || undefined,
    };
  }

  async getContact(resourceName: string) {
    const peopleApi = this.getClient();
    const response = await peopleApi.people.get({
      resourceName,
      personFields: 'names,emailAddresses,phoneNumbers,organizations,photos',
    });

    return this.parseContact(response.data);
  }

  async createContact(contactData: {
    givenName?: string;
    familyName?: string;
    emailAddresses?: any[];
    phoneNumbers?: any[];
    organizations?: any[];
  }) {
    const peopleApi = this.getClient();
    const requestBody: any = {};

    if (contactData.givenName || contactData.familyName) {
      requestBody.names = [
        {
          givenName: contactData.givenName || '',
          familyName: contactData.familyName || '',
        },
      ];
    }

    if (contactData.emailAddresses && contactData.emailAddresses.length > 0) {
      requestBody.emailAddresses = contactData.emailAddresses.map((email) => {
        if (typeof email === 'string') {
          return { value: email, type: 'other' };
        }
        return { value: email.value, type: email.type || 'other' };
      });
    }

    if (contactData.phoneNumbers && contactData.phoneNumbers.length > 0) {
      requestBody.phoneNumbers = contactData.phoneNumbers.map((phone) => {
        if (typeof phone === 'string') {
          return { value: phone, type: 'other' };
        }
        return { value: phone.value, type: phone.type || 'other' };
      });
    }

    if (contactData.organizations && contactData.organizations.length > 0) {
      requestBody.organizations = contactData.organizations.map((org) => ({
        name: org.name || '',
        title: org.title || '',
        department: org.department || '',
      }));
    }

    const response = await peopleApi.people.createContact({
      requestBody,
    });

    return this.parseContact(response.data);
  }

  async updateContact(
    resourceName: string,
    contactData: any,
    updatePersonFields: string[]
  ) {
    const peopleApi = this.getClient();
    const requestBody: any = {};

    if (contactData.givenName || contactData.familyName) {
      requestBody.names = [
        {
          givenName: contactData.givenName || '',
          familyName: contactData.familyName || '',
        },
      ];
    }

    if (contactData.emailAddresses) {
      requestBody.emailAddresses = contactData.emailAddresses.map((email: any) => {
        if (typeof email === 'string') {
          return { value: email, type: 'other' };
        }
        return email;
      });
    }

    if (contactData.phoneNumbers) {
      requestBody.phoneNumbers = contactData.phoneNumbers.map((phone: any) => {
        if (typeof phone === 'string') {
          return { value: phone, type: 'other' };
        }
        return phone;
      });
    }

    const response = await peopleApi.people.updateContact({
      resourceName,
      updatePersonFields: updatePersonFields.join(','),
      requestBody,
    });

    return this.parseContact(response.data);
  }

  async deleteContact(resourceName: string) {
    const peopleApi = this.getClient();
    await peopleApi.people.deleteContact({
      resourceName,
    });
  }

  async listContactGroups() {
    const peopleApi = this.getClient();
    const response = await peopleApi.contactGroups.list({});
    const contactGroups = response.data.contactGroups || [];

    return contactGroups.map((group: any) => ({
      resourceName: group.resourceName,
      etag: group.etag,
      name: group.name || group.formattedName || '',
      memberCount: group.memberCount,
      groupType: group.groupType,
    }));
  }
}

/**
 * OAuth Manager for Cloudflare Workers
 */
class CloudflareOAuthManager {
  private env: Env;

  constructor(env: Env) {
    this.env = env;
  }

  private getOAuth2Client() {
    return new google.auth.OAuth2(
      this.env.GOOGLE_CLIENT_ID,
      this.env.GOOGLE_CLIENT_SECRET,
      this.env.GOOGLE_REDIRECT_URI
    );
  }

  getAuthorizationUrl(state: string): string {
    const oauth2Client = this.getOAuth2Client();
    return oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/contacts.readonly',
        'https://www.googleapis.com/auth/contacts',
      ],
      state,
      prompt: 'consent',
    });
  }

  async exchangeCodeForTokens(code: string): Promise<OAuthTokens> {
    const oauth2Client = this.getOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    return {
      access_token: tokens.access_token!,
      refresh_token: tokens.refresh_token || undefined,
      expires_in: tokens.expiry_date
        ? Math.floor((tokens.expiry_date - Date.now()) / 1000)
        : 3600,
      token_type: tokens.token_type || 'Bearer',
      scope: tokens.scope || undefined,
    };
  }

  async refreshAccessToken(refreshToken: string): Promise<OAuthTokens> {
    const oauth2Client = this.getOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: refreshToken });

    const { credentials } = await oauth2Client.refreshAccessToken();

    return {
      access_token: credentials.access_token!,
      refresh_token: refreshToken,
      expires_in: credentials.expiry_date
        ? Math.floor((credentials.expiry_date - Date.now()) / 1000)
        : 3600,
      token_type: credentials.token_type || 'Bearer',
      scope: credentials.scope || undefined,
    };
  }

  async storeSession(userId: string, tokens: OAuthTokens): Promise<void> {
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
      : undefined;

    const sessionData: SessionData = {
      userId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt,
      createdAt: new Date().toISOString(),
    };

    await this.env.SESSIONS.put(
      `session:${userId}`,
      JSON.stringify(sessionData),
      { expirationTtl: 60 * 60 * 24 * 30 }
    );
  }

  async getSession(userId: string): Promise<SessionData | null> {
    const data = await this.env.SESSIONS.get(`session:${userId}`);
    return data ? JSON.parse(data) : null;
  }

  async isSessionValid(userId: string): Promise<boolean> {
    const session = await this.getSession(userId);
    if (!session) return false;
    if (!session.expiresAt) return true;
    return new Date(session.expiresAt) > new Date();
  }

  async getValidAccessToken(userId: string): Promise<string | null> {
    const session = await this.getSession(userId);
    if (session && await this.isSessionValid(userId)) {
      return session.accessToken;
    }

    if (session && session.refreshToken) {
      try {
        const newTokens = await this.refreshAccessToken(session.refreshToken);
        await this.storeSession(userId, newTokens);
        return newTokens.access_token;
      } catch (error) {
        console.error('Failed to refresh token from KV:', error);
      }
    }

    try {
      const backendUrl = this.env.BACKEND_API_URL || 
                        (this.env.FRONTEND_URL ? this.env.FRONTEND_URL.replace(/\/$/, '') : null) ||
                        'https://api.zerotwo.app';
      
      const response = await fetch(`${backendUrl}/api/ai/tools/google-contacts/token?userId=${userId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = (await response.json()) as {
          accessToken?: string;
          refreshToken?: string;
          expiresIn?: number;
        };
        if (data.accessToken) {
          await this.storeSession(userId, {
            access_token: data.accessToken,
            refresh_token: data.refreshToken,
            expires_in: data.expiresIn,
            token_type: 'Bearer',
          });
          return data.accessToken;
        }
      }
    } catch (error) {
      console.error('Failed to fetch token from backend API (fallback):', error);
    }

    return null;
  }

  async removeSession(userId: string): Promise<void> {
    await this.env.SESSIONS.delete(`session:${userId}`);
  }
}

/**
 * CORS headers
 */
function getCorsHeaders(origin?: string): Record<string, string> {
  const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://zerotwo.ai',
  ];

  const requestOrigin = origin || '';
  const allowOrigin = allowedOrigins.includes(requestOrigin)
    ? requestOrigin
    : allowedOrigins[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, mcp-session-id, Authorization',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    'Access-Control-Allow-Credentials': 'true',
  };
}

/**
 * Handle OPTIONS requests
 */
function handleOptions(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(request.headers.get('Origin') || undefined),
  });
}

/**
 * Execute MCP tool
 */
async function executeTool(
  toolName: string,
  args: any,
  oauthManager: CloudflareOAuthManager,
  env: Env,
  requestHeaders?: Headers
): Promise<any> {
  const userId = args?.userId;
  
  if (!userId) {
    return {
      content: [
        {
          type: 'text',
          text: 'User ID is required for all Google Contacts operations.',
        },
      ],
      isError: true,
    };
  }

  // First, try to get access token from X-Access-Token header (passed directly from backend)
  let accessToken = requestHeaders?.get('X-Access-Token') || null;
  
  // If not in header, fall back to KV storage lookup
  if (!accessToken) {
    accessToken = await oauthManager.getValidAccessToken(userId);
  }
  
  if (!accessToken) {
    return {
      content: [
        {
          type: 'text',
          text: 'Authentication required. Please authenticate with Google Contacts first.',
        },
      ],
      isError: true,
    };
  }

  const contactsClient = new ContactsClientWorker(accessToken, env);

  try {
    switch (toolName) {
      case 'google_contacts_list': {
        const { query, maxResults, sortOrder } = args;
        const result = await contactsClient.listContacts({
          query,
          maxResults,
          sortOrder,
        });

        const output = {
          contacts: result.contacts.map((contact) => ({
            resourceName: contact.resourceName,
            displayName: contact.displayName,
            givenName: contact.givenName,
            familyName: contact.familyName,
            emailAddresses: contact.emailAddresses,
            phoneNumbers: contact.phoneNumbers,
            organizations: contact.organizations,
          })),
          count: result.contacts.length,
          nextPageToken: result.nextPageToken,
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      case 'google_contacts_get': {
        const { resourceName } = args;
        const contact = await contactsClient.getContact(resourceName);

        const output = {
          contact: {
            resourceName: contact.resourceName,
            displayName: contact.displayName,
            givenName: contact.givenName,
            familyName: contact.familyName,
            emailAddresses: contact.emailAddresses,
            phoneNumbers: contact.phoneNumbers,
            organizations: contact.organizations,
            photo: contact.photo,
          },
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      case 'google_contacts_create': {
        const { givenName, familyName, emailAddresses, phoneNumbers, organizations } = args;
        const contact = await contactsClient.createContact({
          givenName,
          familyName,
          emailAddresses,
          phoneNumbers,
          organizations,
        });

        const output = {
          success: true,
          contact: {
            resourceName: contact.resourceName,
            displayName: contact.displayName,
            emailAddresses: contact.emailAddresses,
            phoneNumbers: contact.phoneNumbers,
          },
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      case 'google_contacts_update': {
        const { resourceName, givenName, familyName, emailAddresses, phoneNumbers, updatePersonFields } = args;
        const contact = await contactsClient.updateContact(
          resourceName,
          { givenName, familyName, emailAddresses, phoneNumbers },
          updatePersonFields
        );

        const output = {
          success: true,
          contact: {
            resourceName: contact.resourceName,
            displayName: contact.displayName,
            emailAddresses: contact.emailAddresses,
            phoneNumbers: contact.phoneNumbers,
          },
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      case 'google_contacts_delete': {
        const { resourceName } = args;
        await contactsClient.deleteContact(resourceName);

        const output = {
          success: true,
          message: `Contact ${resourceName} deleted successfully`,
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      case 'google_contacts_groups': {
        const groups = await contactsClient.listContactGroups();
        const output = {
          groups: groups.map((group) => ({
            resourceName: group.resourceName,
            name: group.name,
            memberCount: group.memberCount,
            groupType: group.groupType,
          })),
          count: groups.length,
        };

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        };
      }

      default:
        return {
          content: [
            {
              type: 'text',
              text: `Unknown tool: ${toolName}`,
            },
          ],
          isError: true,
        };
    }
  } catch (error: any) {
    console.error(`Error executing tool ${toolName}:`, error);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
}

/**
 * Handle MCP protocol requests
 */
async function handleMcpRequest(
  request: Request,
  env: Env,
  oauthManager: CloudflareOAuthManager
): Promise<Response> {
  try {
    const body = (await request.json()) as {
      method?: string;
      id?: string | number;
      params?: {
        name?: string;
        arguments?: any;
      };
    };

    // Handle initialize request
    if (body.method === 'initialize') {
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: {},
            },
            serverInfo: {
              name: env.MCP_SERVER_NAME || 'google-contacts-mcp-server',
              version: env.MCP_SERVER_VERSION || '1.0.0',
            },
          },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...getCorsHeaders(request.headers.get('Origin') || undefined),
          },
        }
      );
    }

    // Handle tools/list request
    if (body.method === 'tools/list') {
      const tools = contactsTools.map((tool) => {
        const schema = tool.definition.inputSchema as any;
        const properties: Record<string, any> = {};
        
        if (schema && typeof schema === 'object') {
          if (schema.shape) {
            Object.entries(schema.shape).forEach(([key, value]: [string, any]) => {
              properties[key] = {
                type: value._def?.typeName === 'ZodString' ? 'string' : 
                      value._def?.typeName === 'ZodNumber' ? 'number' :
                      value._def?.typeName === 'ZodBoolean' ? 'boolean' :
                      value._def?.typeName === 'ZodArray' ? 'array' : 'string',
                description: value.description || value._def?.description || '',
              };
            });
          }
        }

        return {
          name: tool.name,
          description: tool.definition.description || tool.definition.title || '',
          inputSchema: {
            type: 'object',
            properties,
            required: [],
          },
        };
      });

      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            tools,
          },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...getCorsHeaders(request.headers.get('Origin') || undefined),
          },
        }
      );
    }

    // Handle tools/call request
    if (body.method === 'tools/call') {
      if (!body.params || !body.params.name) {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: body.id,
            error: {
              code: -32602,
              message: 'Tool name is required',
            },
          }),
          {
            status: 400,
            headers: {
              'Content-Type': 'application/json',
              ...getCorsHeaders(),
            },
          }
        );
      }

      const { name, arguments: args } = body.params;
      const result = await executeTool(name, args || {}, oauthManager, env, request.headers);

      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: {
            content: result.content,
            isError: result.isError || false,
          },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...getCorsHeaders(request.headers.get('Origin') || undefined),
          },
        }
      );
    }

    // Handle resources/list - return empty list (MCP spec: servers without resources return [])
    if (body.method === 'resources/list') {
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: { resources: [] },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...getCorsHeaders(request.headers.get('Origin') || undefined),
          },
        }
      );
    }

    // Handle prompts/list - return empty list (MCP spec: servers without prompts return [])
    if (body.method === 'prompts/list') {
      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id,
          result: { prompts: [] },
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            ...getCorsHeaders(request.headers.get('Origin') || undefined),
          },
        }
      );
    }

    // Handle notifications (no id field, no response expected)
    // Notifications like notifications/initialized don't have an id and don't require a JSON-RPC response
    // Use 204 No Content for proper HTTP semantics
    if (body.method?.startsWith('notifications/') || (!body.id && body.method)) {
      // For notifications, just acknowledge with 204 No Content
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request.headers.get('Origin') || undefined),
      });
    }

    // Unknown method (only for requests with id)
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: body.id,
        error: {
          code: -32601,
          message: 'Method not found',
        },
      }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          ...getCorsHeaders(request.headers.get('Origin') || undefined),
        },
      }
    );
  } catch (error: any) {
    console.error('MCP request error:', error);
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32603,
          message: 'Internal error',
          data: error.message,
        },
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          ...getCorsHeaders(request.headers.get('Origin') || undefined),
        },
      }
    );
  }
}

/**
 * Main Worker fetch handler
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const corsHeaders = getCorsHeaders(origin || undefined);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return handleOptions(request);
    }

    try {
      const oauthManager = new CloudflareOAuthManager(env);

      // Health check
      if (url.pathname === '/health' || url.pathname === '/') {
        return new Response(
          JSON.stringify({
            status: 'healthy',
            server: env.MCP_SERVER_NAME,
            version: env.MCP_SERVER_VERSION,
            timestamp: new Date().toISOString(),
          }),
          {
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders,
            },
          }
        );
      }

      // OAuth authorization endpoint
      if (url.pathname === '/oauth/authorize' && request.method === 'GET') {
        const userId = url.searchParams.get('userId');
        const state = url.searchParams.get('state');

        if (!userId || !state) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters: userId and state' }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders },
            }
          );
        }

        const authUrl = oauthManager.getAuthorizationUrl(state);

        return new Response(
          JSON.stringify({ authorizationUrl: authUrl, state }),
          {
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          }
        );
      }

      // OAuth callback endpoint
      if (url.pathname === '/oauth/callback' && request.method === 'GET') {
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        if (error) {
          return Response.redirect(
            `${env.FRONTEND_URL}/settings?oauth_error=${encodeURIComponent(error)}`,
            302
          );
        }

        if (!code || !state) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters: code and state' }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders },
            }
          );
        }

        const tokens = await oauthManager.exchangeCodeForTokens(code);
        const userId = state;

        await oauthManager.storeSession(userId, tokens);

        return Response.redirect(
          `${env.FRONTEND_URL}/settings?oauth_success=true&provider=google_contacts`,
          302
        );
      }

      // OAuth refresh endpoint
      if (url.pathname === '/oauth/refresh' && request.method === 'POST') {
        const body = (await request.json()) as { userId?: string; refreshToken?: string };
        const { userId, refreshToken } = body;

        if (!userId || !refreshToken) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameters: userId and refreshToken' }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders },
            }
          );
        }

        const tokens = await oauthManager.refreshAccessToken(refreshToken);
        await oauthManager.storeSession(userId, tokens);

        return new Response(
          JSON.stringify({
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresIn: tokens.expires_in,
            timestamp: new Date().toISOString(),
          }),
          {
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          }
        );
      }

      // OAuth disconnect endpoint
      if (url.pathname === '/oauth/disconnect' && request.method === 'POST') {
        const body = (await request.json()) as { userId?: string };
        const { userId } = body;

        if (!userId) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: userId' }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json', ...corsHeaders },
            }
          );
        }

        await oauthManager.removeSession(userId);

        return new Response(
          JSON.stringify({ success: true, message: 'Successfully disconnected' }),
          {
            headers: { 'Content-Type': 'application/json', ...corsHeaders },
          }
        );
      }

      // MCP endpoint - POST for JSON-RPC
      if (url.pathname === '/mcp' && request.method === 'POST') {
        return handleMcpRequest(request, env, oauthManager);
      }

      // 404 - Not Found
      return new Response(
        JSON.stringify({ error: 'Not Found', message: 'The requested endpoint does not exist' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    } catch (error: any) {
      console.error('Worker error:', error);
      return new Response(
        JSON.stringify({
          error: 'Internal Server Error',
          message: error.message,
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        }
      );
    }
  },
};







