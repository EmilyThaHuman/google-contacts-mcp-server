/**
 * Logger utility for Google Contacts MCP Server
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogOptions {
  [key: string]: any;
}

class Logger {
  private isDevelopment: boolean;

  constructor() {
    this.isDevelopment = process.env.NODE_ENV !== 'production';
  }

  private formatMessage(level: LogLevel, message: string, options?: LogOptions): string {
    const timestamp = new Date().toISOString();
    const meta = options ? ` ${JSON.stringify(options)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${meta}`;
  }

  debug(message: string, options?: LogOptions): void {
    if (this.isDevelopment) {
      console.debug(this.formatMessage('debug', message, options));
    }
  }

  info(message: string, options?: LogOptions): void {
    console.info(this.formatMessage('info', message, options));
  }

  warn(message: string, options?: LogOptions): void {
    console.warn(this.formatMessage('warn', message, options));
  }

  error(message: string, error?: any): void {
    if (error instanceof Error) {
      console.error(this.formatMessage('error', message, {
        error: error.message,
        stack: error.stack,
      }));
    } else if (error) {
      console.error(this.formatMessage('error', message, { error }));
    } else {
      console.error(this.formatMessage('error', message));
    }
  }
}

export const logger = new Logger();







