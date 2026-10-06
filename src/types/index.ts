/**
 * Type definitions for Google Contacts MCP Server
 */

export interface Contact {
  resourceName: string;
  etag: string;
  displayName: string;
  givenName?: string;
  familyName?: string;
  emailAddresses: EmailAddress[];
  phoneNumbers: PhoneNumber[];
  organizations: Organization[];
  photo?: string;
  addresses?: Address[];
  birthdays?: Birthday[];
  biographies?: Biography[];
}

export interface EmailAddress {
  value: string;
  type?: string;
  formattedType?: string;
}

export interface PhoneNumber {
  value: string;
  type?: string;
  formattedType?: string;
}

export interface Organization {
  name?: string;
  title?: string;
  department?: string;
  type?: string;
}

export interface Address {
  formattedValue?: string;
  streetAddress?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  type?: string;
}

export interface Birthday {
  date?: {
    year?: number;
    month?: number;
    day?: number;
  };
  text?: string;
}

export interface Biography {
  value: string;
  contentType?: string;
}

export interface ContactData {
  givenName?: string;
  familyName?: string;
  emailAddresses?: (string | EmailAddress)[];
  phoneNumbers?: (string | PhoneNumber)[];
  organizations?: Organization[];
  addresses?: Address[];
  birthdays?: Birthday[];
  biographies?: Biography[];
}

export interface OAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

export interface SessionData {
  userId: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  createdAt: Date;
}

export interface ListContactsOptions {
  query?: string;
  maxResults?: number;
  sortOrder?: 'LAST_MODIFIED_DESCENDING' | 'LAST_MODIFIED_ASCENDING' | 'FIRST_NAME_ASCENDING' | 'LAST_NAME_ASCENDING';
  personFields?: string[];
}

export interface ContactGroup {
  resourceName: string;
  etag: string;
  name: string;
  memberCount?: number;
  groupType?: string;
}







