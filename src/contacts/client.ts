/**
 * Google Contacts API Client wrapper
 */

import { google } from 'googleapis';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { Contact, ContactData, ListContactsOptions, ContactGroup } from '../types/index.js';

export class ContactsClient {
  /**
   * Create People API client with access token
   */
  private getClient(accessToken: string) {
    const oauth2Client = new google.auth.OAuth2(
      config.google.clientId,
      config.google.clientSecret,
      config.google.redirectUri
    );

    oauth2Client.setCredentials({
      access_token: accessToken,
    });

    return google.people({ version: 'v1', auth: oauth2Client });
  }

  /**
   * Parse contact person for essential fields
   */
  private parseContact(person: any): Contact {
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
        formattedType: email.formattedType,
      }));
    };

    const getPhones = (phoneNumbers: any[]) => {
      if (!phoneNumbers) return [];
      return phoneNumbers.map((phone) => ({
        value: phone.value,
        type: phone.type || 'other',
        formattedType: phone.formattedType,
      }));
    };

    const getOrganizations = (organizations: any[]) => {
      if (!organizations) return [];
      return organizations.map((org) => ({
        name: org.name || '',
        title: org.title || '',
        department: org.department || '',
        type: org.type,
      }));
    };

    const getAddresses = (addresses: any[]) => {
      if (!addresses) return [];
      return addresses.map((addr) => ({
        formattedValue: addr.formattedValue,
        streetAddress: addr.streetAddress,
        city: addr.city,
        region: addr.region,
        postalCode: addr.postalCode,
        country: addr.country,
        type: addr.type,
      }));
    };

    const getBirthdays = (birthdays: any[]) => {
      if (!birthdays) return [];
      return birthdays.map((birthday) => ({
        date: birthday.date,
        text: birthday.text,
      }));
    };

    const getBiographies = (biographies: any[]) => {
      if (!biographies) return [];
      return biographies.map((bio) => ({
        value: bio.value,
        contentType: bio.contentType,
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
      addresses: getAddresses(person.addresses),
      birthdays: getBirthdays(person.birthdays),
      biographies: getBiographies(person.biographies),
    };
  }

  /**
   * List Google Contacts with optional filtering
   */
  async listContacts(
    accessToken: string,
    options: ListContactsOptions = {}
  ): Promise<{ contacts: Contact[]; nextPageToken?: string }> {
    try {
      const peopleApi = this.getClient(accessToken);

      const {
        query = '',
        maxResults = 100,
        sortOrder = 'LAST_MODIFIED_DESCENDING',
        personFields = ['names', 'emailAddresses', 'phoneNumbers', 'organizations', 'photos'],
      } = options;

      logger.info('[ContactsClient] Listing contacts', { query, maxResults, sortOrder });

      const requestParams: any = {
        resourceName: 'people/me',
        pageSize: Math.min(Math.max(1, maxResults), 1000),
        personFields: personFields.join(','),
        sortOrder,
      };

      if (query) {
        requestParams.query = query;
      }

      const response = await peopleApi.people.connections.list(requestParams);
      const connections = response.data.connections || [];

      if (connections.length === 0) {
        logger.info('[ContactsClient] No contacts found');
        return { contacts: [] };
      }

      const contacts = connections.map((person) => this.parseContact(person));

      logger.info('[ContactsClient] Successfully retrieved contacts', {
        count: contacts.length,
      });

      return {
        contacts,
        nextPageToken: response.data.nextPageToken || undefined,
      };
    } catch (error) {
      logger.error('[ContactsClient] Error listing contacts:', error);
      throw new Error('Failed to list Google Contacts');
    }
  }

  /**
   * Get a specific contact by resource name
   */
  async getContact(
    accessToken: string,
    resourceName: string,
    personFields: string[] = ['names', 'emailAddresses', 'phoneNumbers', 'organizations', 'photos']
  ): Promise<Contact> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Getting contact', { resourceName });

      const response = await peopleApi.people.get({
        resourceName,
        personFields: personFields.join(','),
      });

      const contact = this.parseContact(response.data);

      logger.info('[ContactsClient] Successfully retrieved contact', { resourceName });

      return contact;
    } catch (error) {
      logger.error('[ContactsClient] Error getting contact:', error);
      throw new Error('Failed to get Google Contact');
    }
  }

  /**
   * Create a new contact
   */
  async createContact(accessToken: string, contactData: ContactData): Promise<Contact> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Creating contact');

      const requestBody: any = {};

      // Add name if provided
      if (contactData.givenName || contactData.familyName) {
        requestBody.names = [
          {
            givenName: contactData.givenName || '',
            familyName: contactData.familyName || '',
          },
        ];
      }

      // Add email addresses if provided
      if (contactData.emailAddresses && contactData.emailAddresses.length > 0) {
        requestBody.emailAddresses = contactData.emailAddresses.map((email) => {
          if (typeof email === 'string') {
            return { value: email, type: 'other' };
          }
          return {
            value: email.value,
            type: email.type || 'other',
          };
        });
      }

      // Add phone numbers if provided
      if (contactData.phoneNumbers && contactData.phoneNumbers.length > 0) {
        requestBody.phoneNumbers = contactData.phoneNumbers.map((phone) => {
          if (typeof phone === 'string') {
            return { value: phone, type: 'other' };
          }
          return {
            value: phone.value,
            type: phone.type || 'other',
          };
        });
      }

      // Add organizations if provided
      if (contactData.organizations && contactData.organizations.length > 0) {
        requestBody.organizations = contactData.organizations.map((org) => ({
          name: org.name || '',
          title: org.title || '',
          department: org.department || '',
        }));
      }

      // Add addresses if provided
      if (contactData.addresses && contactData.addresses.length > 0) {
        requestBody.addresses = contactData.addresses;
      }

      // Add birthdays if provided
      if (contactData.birthdays && contactData.birthdays.length > 0) {
        requestBody.birthdays = contactData.birthdays;
      }

      // Add biographies if provided
      if (contactData.biographies && contactData.biographies.length > 0) {
        requestBody.biographies = contactData.biographies;
      }

      const response = await peopleApi.people.createContact({
        requestBody,
      });

      const createdContact = this.parseContact(response.data);

      logger.info('[ContactsClient] Successfully created contact', {
        resourceName: createdContact.resourceName,
      });

      return createdContact;
    } catch (error) {
      logger.error('[ContactsClient] Error creating contact:', error);
      throw new Error('Failed to create contact');
    }
  }

  /**
   * Update an existing contact
   */
  async updateContact(
    accessToken: string,
    resourceName: string,
    contactData: ContactData,
    updatePersonFields: string[]
  ): Promise<Contact> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Updating contact', { resourceName });

      const requestBody: any = {};

      // Add fields to update
      if (contactData.givenName || contactData.familyName) {
        requestBody.names = [
          {
            givenName: contactData.givenName || '',
            familyName: contactData.familyName || '',
          },
        ];
      }

      if (contactData.emailAddresses) {
        requestBody.emailAddresses = contactData.emailAddresses.map((email) => {
          if (typeof email === 'string') {
            return { value: email, type: 'other' };
          }
          return email;
        });
      }

      if (contactData.phoneNumbers) {
        requestBody.phoneNumbers = contactData.phoneNumbers.map((phone) => {
          if (typeof phone === 'string') {
            return { value: phone, type: 'other' };
          }
          return phone;
        });
      }

      if (contactData.organizations) {
        requestBody.organizations = contactData.organizations;
      }

      if (contactData.addresses) {
        requestBody.addresses = contactData.addresses;
      }

      if (contactData.birthdays) {
        requestBody.birthdays = contactData.birthdays;
      }

      if (contactData.biographies) {
        requestBody.biographies = contactData.biographies;
      }

      const response = await peopleApi.people.updateContact({
        resourceName,
        updatePersonFields: updatePersonFields.join(','),
        requestBody,
      });

      const updatedContact = this.parseContact(response.data);

      logger.info('[ContactsClient] Successfully updated contact', { resourceName });

      return updatedContact;
    } catch (error) {
      logger.error('[ContactsClient] Error updating contact:', error);
      throw new Error('Failed to update contact');
    }
  }

  /**
   * Delete a contact
   */
  async deleteContact(accessToken: string, resourceName: string): Promise<void> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Deleting contact', { resourceName });

      await peopleApi.people.deleteContact({
        resourceName,
      });

      logger.info('[ContactsClient] Successfully deleted contact', { resourceName });
    } catch (error) {
      logger.error('[ContactsClient] Error deleting contact:', error);
      throw new Error('Failed to delete contact');
    }
  }

  /**
   * Get user profile
   */
  async getProfile(accessToken: string): Promise<any> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Getting user profile');

      const response = await peopleApi.people.get({
        resourceName: 'people/me',
        personFields: 'names,emailAddresses,photos',
      });

      const person = response.data;
      const name = person.names?.[0];
      const email = person.emailAddresses?.[0];
      const photo = person.photos?.[0];

      const profile = {
        resourceName: person.resourceName,
        displayName: name?.displayName || '',
        givenName: name?.givenName,
        familyName: name?.familyName,
        emailAddresses: person.emailAddresses || [],
        photos: person.photos || [],
      };

      logger.info('[ContactsClient] Successfully retrieved user profile');
      return profile;
    } catch (error) {
      logger.error('[ContactsClient] Error getting user profile:', error);
      throw new Error('Failed to get user profile');
    }
  }

  /**
   * Search contacts
   */
  async searchContacts(
    accessToken: string,
    query: string,
    maxResults: number = 50
  ): Promise<{ contacts: Contact[]; nextPageToken?: string }> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Searching contacts', { query, maxResults });

      const response = await peopleApi.people.searchContacts({
        query,
        pageSize: Math.min(Math.max(1, maxResults), 1000),
        readMask: 'names,emailAddresses,phoneNumbers,organizations',
      });

      const results = response.data.results || [];
      const contacts = results
        .map((result: any) => result.person)
        .filter((person: any) => person)
        .map((person: any) => this.parseContact(person));

      logger.info('[ContactsClient] Successfully searched contacts', {
        count: contacts.length,
      });

      return {
        contacts,
        nextPageToken: (response.data as { nextPageToken?: string }).nextPageToken || undefined,
      };
    } catch (error) {
      logger.error('[ContactsClient] Error searching contacts:', error);
      throw new Error('Failed to search contacts');
    }
  }

  /**
   * List contact groups
   */
  async listContactGroups(accessToken: string): Promise<ContactGroup[]> {
    try {
      const peopleApi = this.getClient(accessToken);

      logger.info('[ContactsClient] Listing contact groups');

      const response = await peopleApi.contactGroups.list({});
      const contactGroups = response.data.contactGroups || [];

      const groups = contactGroups.map((group: any) => ({
        resourceName: group.resourceName,
        etag: group.etag,
        name: group.name || group.formattedName || '',
        memberCount: group.memberCount,
        groupType: group.groupType,
      }));

      logger.info('[ContactsClient] Successfully retrieved contact groups', {
        count: groups.length,
      });

      return groups;
    } catch (error) {
      logger.error('[ContactsClient] Error listing contact groups:', error);
      throw new Error('Failed to list contact groups');
    }
  }
}

// Singleton instance
export const contactsClient = new ContactsClient();







