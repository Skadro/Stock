// External libs
import fs from "fs";
import http from "http";
import https from "https";
import { Pool } from "express-mysql-session/node_modules/mysql2/typings/mysql/index";
import { Express } from "express";

/**
 * The object model for the command prompt commands
 * @interface
 */
export interface Command {
  name: string;
  aliases: string[];
  execute: (args?: string[]) => void;
}

/**
 * The server configuration model
 * @interface
 */
export interface ServerConfig {
  /**
   * The domain name
   */
  domain: string;

  /**
   * The port number
   */
  port: number;

  /**
   * The root directory of the media files
   */
  rootDir: string;

  /**
   * The server's socket timeout
   */
  socketTimeout: number;

  /**
   * The server's keep-alive timeout
   */
  keepAliveTimeout: number;

  /**
   * The server's request timeout
   */
  requestTimeout: number;

  /**
   * The server's headers timeout
   */
  headersTimeout: number;

  /**
   * The signature expiry time
   */
  signatureExpiry: number;
}

/**
 * The object model for the `config.json` file
 * @interface
 */
export interface ConfigObject {
  /**
   * The server configuration
   */
  server: ServerConfig;

  /**
   * The number of files per page
   */
  filesPerPage: number;

  /**
   * Whether or not account creation is allowed
   */
  signupAllowed: boolean;

  /**
   * Files (in the `views` folder) allowed to be sent to the client
   */
  viewsFiles: string[];
}

/**
 * The object model for storing the server's instances
 * @interface
 */
export interface Server {
  /**
   * The Express app
   */
  app: Express | undefined;

  /**
   * The server instance
   */
  server: http.Server | https.Server | undefined;

  /**
   * The database connection pool
   */
  database: Pool | undefined;
}

/**
 * The encrypted signature object model for file serving
 * @interface
 */
export interface EncryptedSignature {
  /**
   * The initialization vector
   */
  iv: string;

  /**
   * The encrypted signature
   */
  signature: string;
}

/**
 * The file type object model
 * @interface
 */
export interface StockFileType {
  /**
   * The type of media
   */
  mediaType: string | null;

  /**
   * The media MIME type
   */
  contentType: string | null;
}

/**
 * The object model used when sending file to EJS
 * @interface
 */
export interface StockFile {
  /**
   * The media URL
   */
  url: string;

  /**
   * The URL to the raw served file
   */
  source: string | null;

  /**
   * The filename of the media
   */
  filename: string;

  /**
   * The media type object
   */
  type: StockFileType;

  /**
   * The width of the media
   */
  width?: number | undefined;

  /**
   * The height of the media
   */
  height?: number | undefined;
}

/**
 * The object model for `session.user`
 * @interface
 */
export interface User {
  user_id: number;
  username: string;
  email: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  creation_date: number;
  last_active: number;
  admin: boolean;
  password?: string;
  expire?: number;
}

/**
 * The object model used for storing media dimension information
 * @interface
 */
export interface Dimension {
  filepath: string;
  width: number;
  height: number;
  duration?: number | null;
}

/**
 * The class where the `config.json` content and path are stored
 * @class
 */
export class Config {
  /**
   * Configuration object
   */
  config: ConfigObject;

  /**
   * Configiration file path
   */
  readonly configFilePath: string | null = null;

  /**
   * `Config`'s constructor
   * @param configFilePath Config file path
   */
  constructor(configFilePath: string) {
    const config: ConfigObject | null | undefined = JSON.parse(
      fs.readFileSync(configFilePath, "utf-8"),
    );

    if (config && typeof config === "object") {
      this.config = config;
      this.configFilePath = configFilePath;
    } else throw new Error("Invalid config file");
  }

  /**
   * Refreshes the `config` object, re-reading the `config.json` file
   * @function
   * @returns {void}
   */
  reload(): void {
    const config: ConfigObject | null | undefined = JSON.parse(
      fs.readFileSync(this.configFilePath!, "utf-8"),
    );

    if (config && typeof config === "object") this.config = config;
    else throw new Error("Invalid config file");
  }

  /**
   * Rewrites the `config.json` from the stored `config` object or the a `newConfig` object (if defined)
   * @function
   * @param newConfig A `ConfigObject` from where to rewrite the config file
   * @returns {void}
   */
  rewrite(newConfig?: ConfigObject): void {
    if (newConfig) {
      fs.writeFileSync(
        this.configFilePath!,
        JSON.stringify(newConfig, null, "\t"),
        "utf-8",
      );

      this.config = newConfig;
    } else
      fs.writeFileSync(
        this.configFilePath!,
        JSON.stringify(this.config, null, "\t"),
        "utf-8",
      );
  }
}
