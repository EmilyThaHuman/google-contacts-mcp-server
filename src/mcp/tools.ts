/**
 * MCP Tool definitions for Google Contacts operations
 */

import { z } from 'zod';
import { contactsClient } from '../contacts/client.js';
import { oauthManager } from '../auth/oauth-manager.js';
import { logger } from '../utils/logger.js';

/**
 * Get Profile Tool
 */
export const getProfileTool = {
  name: 'google_contacts_get_profile',
  definition: {
    title: 'Get Google Contacts Profile',
    description: 'Use this when you need the signed-in Google Contacts profile for the authenticated account. It is for account context only, not for searching the address book.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
    },
    outputSchema: {
      resourceName: z.string(),
      displayName: z.string(),
      emailAddresses: z.array(z.object({ value: z.string() })).optional(),
      photos: z.array(z.object({ url: z.string() })).optional(),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId } = args;

      logger.info('[Tool:google_contacts_get_profile] Executing', { userId });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const profile = await contactsClient.getProfile(accessToken);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(profile, null, 2),
          },
        ],
        structuredContent: profile,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_get_profile] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error getting profile: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Search Contacts Tool
 */
export const searchContactsTool = {
  name: 'google_contacts_search',
  definition: {
    title: 'Search Google Contacts',
    description: 'Use this to find contacts by name, email, phone number, or other text. It returns `resourceName` values that should be passed to `google_contacts_read` when you need the full contact record.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
      query: z.string().describe('Search query for contacts'),
      maxResults: z.number().min(1).max(1000).default(50).describe('Maximum number of contacts to return'),
    },
    outputSchema: {
      contacts: z.array(
        z.object({
          resourceName: z.string(),
          displayName: z.string(),
          emailAddresses: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
          phoneNumbers: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
        })
      ),
      count: z.number(),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId, query, maxResults } = args;

      logger.info('[Tool:google_contacts_search] Executing', { userId, query, maxResults });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const result = await contactsClient.searchContacts(accessToken, query, maxResults);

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
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(output, null, 2),
          },
        ],
        structuredContent: output,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_search] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error searching contacts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * List Contacts Tool
 */
export const listContactsTool = {
  name: 'google_contacts_list',
  definition: {
    title: 'List Google Contacts',
    description: 'Use this to browse the user\'s contact list without a search query. It returns summary contact records plus `resourceName` values for follow-up reads with `google_contacts_read`.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
      maxResults: z.number().min(1).max(1000).default(100).describe('Maximum number of contacts to return'),
      sortOrder: z.enum(['LAST_MODIFIED_DESCENDING', 'LAST_MODIFIED_ASCENDING', 'FIRST_NAME_ASCENDING', 'LAST_NAME_ASCENDING']).default('LAST_MODIFIED_DESCENDING').describe('Sort order for contacts'),
    },
    outputSchema: {
      contacts: z.array(
        z.object({
          resourceName: z.string(),
          displayName: z.string(),
          emailAddresses: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
          phoneNumbers: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
        })
      ),
      count: z.number(),
      nextPageToken: z.string().optional(),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId, maxResults, sortOrder } = args;

      logger.info('[Tool:google_contacts_list] Executing', { userId, maxResults });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const result = await contactsClient.listContacts(accessToken, {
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
        structuredContent: output,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_list] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error listing contacts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Read Contact Tool
 */
export const readContactTool = {
  name: 'google_contacts_read',
  definition: {
    title: 'Read Google Contact',
    description: 'Use this to load the full details for one Google Contact when you already have its `resourceName` from `google_contacts_search` or `google_contacts_list`.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
      resourceName: z.string().describe('Google Contacts resource name returned by `google_contacts_search` or `google_contacts_list` (for example `people/c1234567890`).'),
    },
    outputSchema: {
      contact: z.object({
        resourceName: z.string(),
        displayName: z.string(),
        emailAddresses: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
        phoneNumbers: z.array(z.object({ value: z.string(), type: z.string().optional() })).optional(),
        addresses: z.array(z.any()).optional(),
        organizations: z.array(z.any()).optional(),
        birthdays: z.array(z.any()).optional(),
      }),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId, resourceName } = args;

      logger.info('[Tool:google_contacts_read] Executing', { userId, resourceName });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const contact = await contactsClient.getContact(accessToken, resourceName);

      const output = {
        contact: {
          resourceName: contact.resourceName,
          displayName: contact.displayName,
          givenName: contact.givenName,
          familyName: contact.familyName,
          emailAddresses: contact.emailAddresses,
          phoneNumbers: contact.phoneNumbers,
          organizations: contact.organizations,
          addresses: contact.addresses,
          birthdays: contact.birthdays,
          biographies: contact.biographies,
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
        structuredContent: output,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_read] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error reading contact: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Create Contact Tool
 */
export const createContactTool = {
  name: 'google_contacts_create',
  definition: {
    title: 'Create Google Contact',
    description: 'Use this to create a new Google Contact record with names, email addresses, phone numbers, and organizations.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
      givenName: z.string().optional().describe('Given name (first name)'),
      familyName: z.string().optional().describe('Family name (last name)'),
      emailAddresses: z.array(
        z.union([
          z.string(),
          z.object({ value: z.string(), type: z.string().optional() })
        ])
      ).optional().describe('Email addresses'),
      phoneNumbers: z.array(
        z.union([
          z.string(),
          z.object({ value: z.string(), type: z.string().optional() })
        ])
      ).optional().describe('Phone numbers'),
      organizations: z.array(
        z.object({
          name: z.string().optional(),
          title: z.string().optional(),
          department: z.string().optional(),
        })
      ).optional().describe('Organizations'),
    },
    outputSchema: {
      success: z.boolean(),
      contact: z.object({
        resourceName: z.string(),
        displayName: z.string(),
      }),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId, givenName, familyName, emailAddresses, phoneNumbers, organizations } = args;

      logger.info('[Tool:google_contacts_create] Executing', { userId, givenName, familyName });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const contact = await contactsClient.createContact(accessToken, {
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
        structuredContent: output,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_create] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error creating contact: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * List Contact Groups Tool
 */
export const listGroupsTool = {
  name: 'google_contacts_list_groups',
  definition: {
    title: 'List Google Contact Groups',
    description: 'Use this to browse the user\'s Google Contact groups/labels and get their `resourceName` identifiers and member counts.',
    inputSchema: {
      userId: z.string().describe('User ID for authentication'),
    },
    outputSchema: {
      groups: z.array(
        z.object({
          resourceName: z.string(),
          name: z.string(),
          memberCount: z.number().optional(),
        })
      ),
      count: z.number(),
    },
  },
  handler: async (args: any, oauthManagerOverride?: any) => {
    try {
      const { userId } = args;

      logger.info('[Tool:google_contacts_list_groups] Executing', { userId });

      const manager = oauthManagerOverride || oauthManager;
      const accessToken = await manager.getValidAccessToken(userId);
      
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

      const groups = await contactsClient.listContactGroups(accessToken);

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
        structuredContent: output,
      };
    } catch (error: any) {
      logger.error('[Tool:google_contacts_list_groups] Error:', error);
      return {
        content: [
          {
            type: 'text',
            text: `Error listing contact groups: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Export all tools
 */
export const contactsTools = [
  getProfileTool,
  searchContactsTool,
  listContactsTool,
  readContactTool,
  createContactTool,
  listGroupsTool,
];
