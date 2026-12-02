// External libs
import fs from "fs";
import path from "path";
import { setTimeout } from "timers/promises";
import http from "http";
import https from "https";
import crypto from "crypto";
import readline from "readline";
import mysql, {
  RowDataPacket,
  PoolConnection,
} from "express-mysql-session/node_modules/mysql2";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import MySQLStore from "express-mysql-session";
import session from "express-session";
import Database, {
  Database as DatabaseType,
  RunResult,
  Statement,
} from "better-sqlite3";

// Routes
import mime from "mime";
import { ProbeResult, probeSync } from "node-av";
import root from "../routes/root";
import views from "../routes/views";
import oembed from "../routes/oembed";
import signup from "../routes/signup";
import login from "../routes/login";
import logout from "../routes/logout";
import user from "../routes/user";
import stock from "../routes/stock";
import upload from "../routes/upload";

// Internal libs
import {
  Command,
  Dimension,
  EncryptedSignature,
  StockFile,
  User,
} from "./Structures";
import { server, config, commands, mediaRegEx } from "./Storage";

const rl: readline.Interface = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

let cmdPrompt: boolean = false;

/**
 * The command prompt command handler
 * @function
 * @returns {void}
 */
export function commandHandler(): void {
  const commandFiles: string[] = fs
    .readdirSync(path.resolve("./src/commands"), "utf-8")
    .filter(
      (command: string) =>
        fs.lstatSync(path.resolve(`./src/commands/${command}`)).isFile() &&
        path.parse(path.resolve(`./src/commands/${command}`)).ext ===
          path.parse(`${__dirname}/${__filename}`).ext,
    );

  commands.clear();

  for (const command of commandFiles) {
    const commandObj: Command | null | undefined = require(
      path.resolve(`./src/commands/${command}`),
    ).default;

    if (commandObj && typeof commandObj === "object")
      commands.set(commandObj.aliases.concat(commandObj.name), commandObj);
  }
}

/**
 * A command prompt within the application that can be used to perform a variety of tasks
 * @function
 * @returns {Promise<void>}
 */
export async function commandPrompt(): Promise<void> {
  while (true) {
    const answer: string = await new Promise<string>(
      (resolve: (value: string | PromiseLike<string>) => void) => {
        rl.question("Command: ", (input: string) => {
          resolve(input);
        });
      },
    );

    try {
      const args: string[] = answer.slice(0).split(/ +/);
      const cmd: string | undefined = args.shift()?.toLowerCase();

      if (cmd) {
        let commandToExecute: Command | undefined = undefined;

        if (commands.size > 0)
          for (const [names, command] of commands.entries()) {
            if (names.includes(cmd)) {
              commandToExecute = command;
              break;
            }
          }
        else throw "There are no commands available";

        if (commandToExecute) commandToExecute.execute(args);
        else throw "Invalid command";

        await setTimeout(1000);
      }
    } catch (err) {
      console.log(err);
      await setTimeout(1000);
    }
  }
}

/**
 * Checks if a string is a positive integer
 * @function
 * @param text The string to be checked
 * @returns {boolean} Whether `text` is a positive integer
 */
export function isInteger(text: any): text is number {
  if (typeof text === "string" && text.length === 0) return false;

  return /^[1-9]\d*$/.test(text);
}

/**
 * Checks if a value is invalid (`null` or `undefined`)
 * @function
 * @param value The value
 * @returns {boolean} Whether the value is invalid or not
 */
export function isInvalid(value: any): value is null | undefined {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.length === 0)
  );
}

/**
 * Checks if the application is running in the `development` mode
 * @function
 * @returns {boolean} Whether the application is running in `development` mode
 */
export function isInDevelopment(): boolean {
  return process.env.NODE_ENV === "development";
}

/**
 * Reduces a filename to its base component and rejects anything unsafe
 * @function
 * @param originalName The raw filename
 * @returns {string | null} the sanitized filename, or null if it can't be made safe
 */
export function sanitizeFilename(originalName: string): string | null {
  const base: string = path.basename(originalName).trim();
  if (!base || base === "." || base === "..") return null;

  return base;
}

/**
 * Resolves `parts` under `base` and guarantees the result stays inside `base`
 * @function
 * @param base The path base
 * @param parts An array of path parts
 * @returns {string | null} the resolved path, or null if it would escape `base`
 */
export function safeJoin(base: string, ...parts: string[]): string | null {
  const baseResolved: string = path.resolve(base);
  const target: string = path.resolve(baseResolved, ...parts);
  if (target !== baseResolved && !target.startsWith(baseResolved + path.sep))
    return null;

  return target;
}

/**
 * Checks if the provided username is valid
 * @function
 * @param username The username string
 * @returns {boolean} Whether or not the username is a string and valid
 */
export function isValidUsername(username: unknown): username is string {
  return typeof username === "string" && /^[a-zA-Z0-9_-]{3,32}$/.test(username);
}

export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Ends a response with `status`, but only if the connection is still writable
 * @function
 * @param res The response object
 * @param status The status with which `res` can be ended.
 * @returns {void}
 */
export function safeError(res: Response, status: number): void {
  if (res.headersSent || res.writableEnded || res.destroyed) return;

  try {
    res.status(status).end();
  } catch (err) {
    if (isInDevelopment()) console.log(err);
  }
}

/**
 * Sends a forbidden response to a request (typically when a signature expires)
 * @function
 * @param res The response object
 * @returns {boolean} Whether the file was successfully sent or an error occurred
 */
export function sendForbidden(res: Response): boolean {
  try {
    res.set("Content-Type", "image/jpeg");
    res
      .status(200)
      .sendFile(
        path.resolve(`./views/403.jpg`),
        (err2: NodeJS.ErrnoException | null | undefined) => {
          if (err2) {
            if (
              isInDevelopment() &&
              err2.code !== "ECONNABORTED" &&
              err2.code !== "ECONNRESET" &&
              err2.code !== "EPIPE"
            )
              console.log(err2);
            safeError(res, 500);
          }
        },
      );

    return true;
  } catch (err) {
    console.log(err);
    return false;
  }
}

export function attachAbortHandling(req: Request, res: Response): void {
  const isBenignAbort: (code?: string) => boolean = (code?: string): boolean =>
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ECONNABORTED" ||
    code === "ERR_STREAM_PREMATURE_CLOSE";

  const handle: (err: NodeJS.ErrnoException) => void = (
    err: NodeJS.ErrnoException,
  ) => {
    if (isInDevelopment() && !isBenignAbort(err.code)) console.log(err);
    safeError(res, 500);
  };

  req.on("error", handle);
  res.on("error", handle);

  req.socket.on("error", (err: NodeJS.ErrnoException) => {
    if (isInDevelopment() && !isBenignAbort(err.code)) console.log(err);
  });
}

/**
 * Encrypts signatures
 * @function
 * @param query The string to encrypt
 * @param secret The decryption key
 * @returns {EncryptedSignature | null} An object containing the `initialization vector` and the `encrypted string` or `null`, in case of an error
 */
export function generateSignature(
  query: string,
  secret: Buffer,
): EncryptedSignature | null {
  try {
    const iv: Buffer<ArrayBuffer> = crypto.randomBytes(16);
    const cipher: crypto.Cipheriv = crypto.createCipheriv(
      "aes-128-cbc",
      secret,
      iv,
    );
    let encryptedQuery: string = cipher.update(query, "utf-8", "hex");
    encryptedQuery += cipher.final("hex");

    return { iv: iv.toString("hex"), signature: encryptedQuery };
  } catch (err) {
    console.log(err);
    return null;
  }
}

/**
 * Decrypts signatures
 * @function
 * @param encryptedQuery The encrypted string
 * @param secret The decryption key
 * @param iv The initialization vector
 * @returns {string | null} The `decrypted string` or `null`, in case of an error
 */
export function decryptSignature(
  encryptedQuery: string,
  secret: Buffer,
  iv: string,
): string | null {
  try {
    const decipher: crypto.Decipheriv = crypto.createDecipheriv(
      "aes-128-cbc",
      secret,
      Buffer.from(iv, "hex"),
    );
    let decryptedQuery: string = decipher.update(
      encryptedQuery,
      "hex",
      "utf-8",
    );
    decryptedQuery += decipher.final("utf-8");

    return decryptedQuery;
  } catch (_err: unknown) {
    return null;
  }
}

/**
 * Checks the difference between a given time and the current time
 *
 * @function
 * @param time The time (in seconds)
 * @param maxDifference The maximum required difference between `Date.now()` and `time`
 * @returns {boolean} Whether the difference between `Date.now()` and `time` is less than or equal to `maxDifference`
 */
export function checkTimeDifference(
  time: string | number,
  maxDifference: number,
): boolean {
  try {
    const timestamp: number = parseInt(time.toString(), 10);
    const difference: number = Math.floor((Date.now() - timestamp) / 1000);

    return difference <= maxDifference;
  } catch (err) {
    console.log(err);
    return false;
  }
}

/**
 * Checks if a file is a valid media file or zip archive
 * @function
 * @param ext The file extention
 * @param zip Whether add the zip extention as a requirement to pass the check
 * @returns {boolean} Whether the file is an image, a video or a zip archive
 */
export function checkFileExtention(ext: string, zip: boolean): boolean {
  return (
    mediaRegEx.image.test(ext) ||
    mediaRegEx.video.test(ext) ||
    (zip && mediaRegEx.archive.test(ext))
  );
}

export function getUser(
  userObj: RowDataPacket,
  includePassword?: boolean,
): User | undefined {
  if (
    userObj.user_id !== undefined &&
    userObj.username !== undefined &&
    userObj.email !== undefined &&
    userObj.password !== undefined &&
    userObj.creation_date !== undefined &&
    userObj.last_active !== undefined &&
    userObj.admin !== undefined &&
    typeof userObj.user_id === "number" &&
    typeof userObj.username === "string" &&
    typeof userObj.email === "string" &&
    typeof userObj.password === "string" &&
    typeof userObj.creation_date === "object" &&
    typeof userObj.last_active === "object" &&
    typeof userObj.admin === "number" &&
    (userObj.admin === 1 || userObj.admin === 0)
  )
    return {
      user_id: userObj.user_id,
      username: userObj.username,
      email: userObj.email,
      ...(includePassword ? { password: userObj.password } : {}),
      display_name: userObj.display_name,
      bio: userObj.bio,
      avatar_url: userObj.avatar_url,
      creation_date: userObj.creation_date,
      last_active: userObj.last_active,
      admin: userObj.admin === 1,
    };

  return undefined;
}

export function hashPassword(rawPassword: string, salt?: string): string {
  const usedSalt: string =
    salt !== undefined && salt.length > 0
      ? salt
      : crypto.randomBytes(32).toString("hex");

  return `${crypto.pbkdf2Sync(rawPassword, usedSalt, 1000, 64, "sha512").toString("hex")}/${usedSalt}`;
}

/**
 * Setups the database connection
 * @function
 * @returns {void}
 */
export function databaseConnectionSetup(): void {
  try {
    if (
      process.env.DB_HOST &&
      process.env.DB_PORT &&
      process.env.DB_USER &&
      process.env.DB_PASSWORD &&
      process.env.DB_DATABASE &&
      process.env.DB_CONNECTION_LIMIT &&
      process.env.DB_MAX_IDLE &&
      process.env.DB_IDLE_TIMEOUT &&
      process.env.DB_KEEP_ALIVE
    ) {
      server.database = mysql.createPool({
        host: process.env.DB_HOST,
        port: Number.parseInt(process.env.DB_PORT),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        waitForConnections: true,
        connectionLimit: Number.parseInt(process.env.DB_CONNECTION_LIMIT),
        maxIdle: Number.parseInt(process.env.DB_MAX_IDLE),
        idleTimeout: Number.parseInt(process.env.DB_IDLE_TIMEOUT),
        queueLimit: 0,
        enableKeepAlive:
          process.env.DB_KEEP_ALIVE.toLowerCase() === "true" ||
          process.env.DB_KEEP_ALIVE === "1",
      });

      server.database.getConnection(
        (err: NodeJS.ErrnoException | null, connection: PoolConnection) => {
          if (server.database) {
            if (err) {
              console.log("Failed to connect to the database", err);
              process.exit(0);
            }

            connection.execute(
              "CREATE TABLE IF NOT EXISTS `users` (`user_id` INT NOT NULL AUTO_INCREMENT , `username` VARCHAR(255) NOT NULL , `email` VARCHAR(255) NOT NULL , `password` VARCHAR(255) NOT NULL , `display_name` VARCHAR(255) NULL DEFAULT NULL , `bio` TEXT NULL DEFAULT NULL , `avatar_url` VARCHAR(255) NULL DEFAULT NULL , `creation_date` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP , `last_active` TIMESTAMP DEFAULT CURRENT_TIMESTAMP , `admin` BOOLEAN NOT NULL DEFAULT FALSE , PRIMARY KEY (`user_id`) , UNIQUE `USERNAME` (`username`) , UNIQUE `EMAIL` (`email`))",
            );
            connection.execute(
              "CREATE TABLE IF NOT EXISTS `sessions` (`session_id` VARCHAR(255) NOT NULL , `session_data` TEXT NOT NULL , `expire_date` INT(11) UNSIGNED NOT NULL , PRIMARY KEY(`session_id`))",
            );
          }
        },
      );

      console.log("Connected to the database");
    } else throw "Invalid database configuration";
  } catch (err) {
    console.log("Failed to connect to the database", err);
    process.exit(0);
  }
}

/**
 * Gets the HTTP protocol based on the presence of a TLS certificate
 * @function
 * @returns {'http' | 'https'} The URL protocol
 */
export function getURLProtocol(): "http" | "https" {
  return process.env.TLS_CERT && process.env.TLS_KEY ? "https" : "http";
}

/**
 * Gets the port in the URL syntax
 *
 * Returns `''` if the port is either `80` or `443` and `keepPort` is not provided, `undefined` or `false`, as modern browsers omit the port if it is one of those two
 * @function
 * @param port The port
 * @param keepPort Whether to return the `port` with a leading `:`, even if `80` or `443`
 * @returns {'' | `:${number}`} The port in URL syntax (`:port`) or `''`, if `80` or '443' and `keepPort` is not provided, `undefined` or `false`
 */
export function getURLPort(
  port: number,
  keepPort?: boolean,
): "" | `:${number}` {
  if (Number.isInteger(port))
    return (port === 80 || port === 443) && !keepPort ? "" : `:${port}`;
  else throw new Error("Invalid port number");
}

/**
 * Constructs the stock URL, based on what URI components are provided
 * @function
 * @param parts URI components
 * @returns {string} The URL
 */
export function getURL(...parts: (string | null | undefined)[]): string {
  let url: string = `${getURLProtocol()}://${config.config.server.domain}${getURLPort(config.config.server.port)}`;

  parts
    .filter(
      (part: string | null | undefined) => part !== null && part !== undefined,
    )
    .forEach((part: string) => (url += `/${part}`));

  return url;
}

/**
 * Setups the server and the Express routes
 * @function
 * @returns {void}
 */
export function serverSetup(): void {
  if (server.app)
    try {
      if (!process.env.SESSION_SECRET) {
        console.log("You need to provide a session secret");
        return;
      }

      if (!process.env.MEDIA_KEY || process.env.MEDIA_KEY.length !== 32) {
        console.log("You need to provide a valid media signature key");
        return;
      }

      server.app.disable("x-powered-by");
      server.app.set("view engine", "ejs");
      server.app.set("views", path.resolve(`./views`));

      server.app.use(express.urlencoded({ extended: true }));

      if (isInDevelopment())
        server.app.use((req: Request, _res: Response, next: NextFunction) => {
          console.log(
            `\n${new Date(Date.now()).toString()}:\nIP: ${req.ip}\nURL: ${req.originalUrl}\nMethod: ${req.method}\nRequest headers:\n  ${req.rawHeaders
              .map((value: string, index: number) =>
                index % 2 === 0 ? `\n  ${value.trim()}` : `: ${value.trim()}`,
              )
              .join("")
              .trim()}\nRequest body: ${req.body}`,
          );
          next();
        });

      if (!server.database)
        throw new Error("The database connection pool is invalid");

      const sessionStore: MySQLStore.MySQLStore = new (MySQLStore(session))(
        {
          expiration: 2419200000,
          createDatabaseTable: false,
          clearExpired: true,
          checkExpirationInterval: 18000000,
          schema: {
            tableName: "sessions",
            columnNames: {
              session_id: "session_id",
              expires: "expire_date",
              data: "session_data",
            },
          },
        },
        server.database,
      );

      const isHttps: boolean = getURLProtocol() === "https";

      server.app.use(
        cors(),
        helmet({
          contentSecurityPolicy: {
            useDefaults: false,
            reportOnly: false,
            directives: {
              "default-src": ["'self'"],
              "base-uri": ["'self'"],
              "font-src": ["'self'", "https:", "data:"],
              "form-action": ["'self'"],
              "frame-ancestors": ["*"],
              "img-src": ["'self'", "https:", "data:"],
              "media-src": ["'self'", "https:", "data:"],
              "object-src": ["'none'"],
              "script-src": ["'self'", "'unsafe-inline'"],
              "script-src-attr": ["'none'"],
              "style-src": ["'self'", "https:", "'unsafe-inline'"],
              ...(isHttps ? { "upgrade-insecure-requests": [] } : {}),
            },
          },
          crossOriginEmbedderPolicy: { policy: "credentialless" },
          crossOriginOpenerPolicy: isHttps ? { policy: "same-origin" } : false,
          crossOriginResourcePolicy: { policy: "cross-origin" },
          dnsPrefetchControl: { allow: false },
          frameguard: false,
          hidePoweredBy: true,
          hsts: isHttps,
          ieNoOpen: true,
          noSniff: true,
          originAgentCluster: false,
          permittedCrossDomainPolicies: { permittedPolicies: "none" },
          referrerPolicy: { policy: "no-referrer" },
          xssFilter: false,
        }),
        (_req: Request, res: Response, next: NextFunction) => {
          res.set("Origin-Agent-Cluster", getURL());
          res.set("Cache-Control", "public, max-age=31536000, immutable");
          res.set("Expires", new Date(Date.now() + 31536000000).toUTCString());

          next();
        },
        compression(),
        (req: Request, res: Response, next: NextFunction) => {
          const isHostValid: boolean = req.headers.host
            ? req.headers.host === config.config.server.domain ||
              req.headers.host ===
                `${config.config.server.domain}${getURLPort(config.config.server.port, true)}`
            : false;

          if (!isHostValid) {
            res.status(404).end();
            if (isInDevelopment()) console.log(`${req.ip} redirected`);
          } else next();
        },
        session({
          secret: process.env.SESSION_SECRET,
          resave: false,
          saveUninitialized: false,
          store: sessionStore,
          cookie: {
            secure:
              process.env.TLS_KEY !== undefined &&
              process.env.TLS_CERT !== undefined,
            httpOnly: true,
            maxAge: 2419200000,
            domain: config.config.server.domain,
            sameSite: "strict",
          },
        }),
        (req: Request, res: Response, next: NextFunction) => {
          attachAbortHandling(req, res);
          next();
        },
        root,
        views,
        oembed,
        signup,
        login,
        logout,
        user,
        stock,
        upload,
        (_req: Request, res: Response, _next: NextFunction) => {
          res.status(404).end();
        },
      );

      if (process.env.TLS_KEY && process.env.TLS_CERT)
        server.server = https.createServer(
          {
            key: fs.readFileSync(path.resolve(process.env.TLS_KEY)),
            cert: fs.readFileSync(path.resolve(process.env.TLS_CERT)),
          },
          server.app,
        );
      else server.server = http.createServer(server.app);

      server.server.timeout = config.config.server.socketTimeout;
      server.server.keepAliveTimeout = config.config.server.keepAliveTimeout;
      server.server.requestTimeout = config.config.server.requestTimeout;
      server.server.headersTimeout = config.config.server.headersTimeout;

      server.server.listen(config.config.server.port, () => {
        console.log(
          `Listening on port ${config.config.server.port} ${isHttps ? "(HTTPS)" : "(HTTP)"}`,
        );

        if (!cmdPrompt) {
          cmdPrompt = true;
          commandPrompt();
        }
      });
    } catch (err) {
      console.log(err);
      process.exit(7);
    }
  else {
    console.log("Express app not initialized");
    process.exit(0);
  }
}

/**
 * Closes all connections and stops the server
 * @function
 * @returns {void}
 */
export function stopServer(): void {
  try {
    if (server.app) server.app.removeAllListeners();

    if (server.server) {
      server.server.removeAllListeners();
      server.server.closeAllConnections();
      server.server.unref();
      server.server.close((err: Error | undefined) => {
        if (err) {
          if (isInDevelopment()) console.log(err);
          process.exit(0);
        }
      });
    }
  } catch (err) {
    console.log(err);
    process.exit(0);
  }
}

/**
 * Changes the domain name for the server
 * @function
 * @param domain The new domain name
 * @returns {void}
 */
export function changeDomain(domain: string): void {
  config.config.server.domain = domain;
  config.rewrite();

  console.log(
    "Domain changed successfully. You may need to restart the server for the changes to take effect",
  );
}

/**
 * Changes the port for the server
 * @function
 * @param port The new port
 * @returns {void}
 */
export function changePort(port: number): void {
  config.config.server.port = port;
  config.rewrite();

  console.log(
    "Port changed successfully. You need to restart the server for the changes to take effect",
  );
}

/**
 * Changes the root directory of the server
 * @function
 * @param dirName The new directory name
 * @returns {void}
 */
export function changeDir(dirName: string): void {
  config.config.server.rootDir = dirName;
  config.rewrite();

  console.log(
    'Directory changed successfully. You need to restart the server for the changes to take effect. You will also need to run the \"createtoday\" command to create the new folder',
  );
}

/**
 * Changes the server's `socket` timeout
 * @function
 * @param timeout The new `socket` timeout
 * @returns {void}
 */
export function changeSocketTimeout(timeout: number): void {
  config.config.server.socketTimeout = timeout;
  config.rewrite();
  if (server.server) server.server.timeout = config.config.server.socketTimeout;

  console.log(
    "Socket timeout changed successfully. Note that the timeout for existing connections has not been changed",
  );
}

/**
 * Changes the server's `keep-alive` timeout
 * @function
 * @param timeout The new `keep-alive` timeout
 * @returns {void}
 */
export function changeKeepAliveTimeout(timeout: number): void {
  config.config.server.keepAliveTimeout = timeout;
  config.rewrite();
  if (server.server)
    server.server.keepAliveTimeout = config.config.server.keepAliveTimeout;

  console.log(
    "Server keep-alive timeout changed successfully. Note that the timeout for existing connections has not been changed",
  );
}

/**
 * Changes the server's `request` timeout
 * @function
 * @param timeout The new `request` timeout
 * @returns {void}
 */
export function changeRequestTimeout(timeout: number): void {
  config.config.server.requestTimeout = timeout;
  config.rewrite();
  if (server.server)
    server.server.requestTimeout = config.config.server.requestTimeout;

  console.log(
    "Server request timeout changed successfully. Note that the timeout for existing connections has not been changed",
  );
}

/**
 * Changes the server's `headers` timeout
 * @function
 * @param timeout The new `headers` timeout
 * @returns {void}
 */
export function changeHeadersTimeout(timeout: number): void {
  config.config.server.headersTimeout = timeout;
  config.rewrite();
  if (server.server)
    server.server.headersTimeout = config.config.server.headersTimeout;

  console.log(
    "Server headers timeout changed successfully. Note that the timeout for existing connections has not been changed",
  );
}

/**
 * Changes the expiration time of the signatures
 * @function
 * @param expiry The new expiry time (in milliseconds)
 * @returns {void}
 */
export function changeSignatureExpiry(expiry: number): void {
  config.config.server.signatureExpiry = expiry;
  config.rewrite();

  console.log("Signature expiry time changed successfully.");
}

/**
 * Changes the number of files per page
 * @function
 * @param filesPerPage The new `files per page` value
 * @returns {void}
 */
export function changeFilesPerPage(filesPerPage: number): void {
  config.config.filesPerPage = filesPerPage;
  config.rewrite();

  console.log("Files per page value changed successfully");
}

/**
 * Changes the switch for the account creation permission
 * @function
 * @param signupAllowedSwitch The new `signup allowed` boolean value
 * @returns {void}
 */
export function changeSignupAllowed(signupAllowedSwitch: boolean): void {
  config.config.signupAllowed = signupAllowedSwitch;
  config.rewrite();

  console.log("Signup allowed value changed successfully");
}

export function processFiles(
  fullPath: string,
  username: string,
  req: Request,
  res: Response,
  redirectURL?: string,
  dirPath?: string,
  profileView?: true,
): { files: StockFile[]; pages: number } | undefined {
  let files: StockFile[] | string[] = fs.readdirSync(fullPath, "utf-8");

  const dirs: Set<string> = new Set<string>();

  const directories: string[] = files.filter((file: string) => {
    if (fs.lstatSync(`${fullPath}/${file}`).isDirectory()) {
      dirs.add(file);
      return true;
    } else return false;
  });

  files = [
    ...directories.sort((a: string, b: string) =>
      a.localeCompare(b, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    ),
    ...files
      .filter((file: string) => !dirs.has(file))
      .sort((a: string, b: string) =>
        a.localeCompare(b, undefined, {
          numeric: true,
          sensitivity: "base",
        }),
      ),
  ];

  const pages: number = Math.ceil(files.length / config.config.filesPerPage);

  if (profileView === undefined) {
    if (
      redirectURL &&
      req.query.page &&
      isInteger(req.query.page.toString()) &&
      (parseInt(req.query.page.toString()) > pages ||
        parseInt(req.query.page.toString()) < 1)
    ) {
      res.redirect(redirectURL);
      return undefined;
    }

    const startIndex: number =
      ((req.query.page ? parseInt(req.query.page.toString()) : 1) - 1) *
      config.config.filesPerPage;
    const endIndex: number = Math.min(
      startIndex + config.config.filesPerPage,
      files.length,
    );

    files = files.slice(startIndex, endIndex);
  } else if (files.length > 10) files = files.slice(0, 9);

  const dimensionsPath: string = path.resolve(
    `./${config.config.server.rootDir}/${username}/dimensions.db`,
  );
  const dimensions: DatabaseType = new Database(dimensionsPath);

  dimensions.pragma("journal_mode = WAL");
  dimensions.exec(
    `CREATE TABLE IF NOT EXISTS dimensions (filepath TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL, duration INTEGER NULL)`,
  );

  const selectDnStmt: Statement<string, Dimension> = dimensions.prepare<
    string,
    Dimension
  >(
    "SELECT filepath, width, height, duration FROM dimensions WHERE filepath = ?",
  );

  const key: Buffer = Buffer.from(process.env.MEDIA_KEY!, "hex");

  try {
    files = files
      .map((file: string) => {
        const filePath: string = `${fullPath}/${file}`;
        const fileStats: fs.Stats = fs.lstatSync(filePath);

        const signature: EncryptedSignature | null = !fileStats.isDirectory()
          ? generateSignature(`${Date.now()}|${path.parse(filePath).base}`, key)
          : null;
        if (!signature && !fileStats.isDirectory()) throw "Invalid sig";

        let fileDimensions: Dimension | undefined = undefined;

        if (!fileStats.isDirectory())
          fileDimensions = selectDnStmt.get(filePath);

        return {
          url: `/user/${username}/stock${dirPath ? `/${dirPath}` : ""}/${file}`,
          source: fileStats.isDirectory()
            ? `/user/${username}/stock${dirPath ? `/${dirPath}` : ""}/${file}`
            : signature
              ? `/user/${username}/stock${dirPath ? `/${dirPath}` : ""}/${file}?source=1&signature=${signature.signature}&iv=${signature.iv}`
              : null,
          filename: path.parse(filePath).base,
          type: {
            mediaType: fileStats.isDirectory()
              ? "directory"
              : mediaRegEx.image.test(path.parse(filePath).ext)
                ? "image"
                : mediaRegEx.video.test(path.parse(filePath).ext)
                  ? "video"
                  : null,
            contentType: fileStats.isDirectory()
              ? "directory"
              : mime.getType(path.parse(filePath).ext),
          },
          ...(fileDimensions
            ? {
                width: fileDimensions.width,
                height: fileDimensions.height,
              }
            : {}),
        };
      })
      .filter(
        (file: StockFile) => file.type.mediaType && file.type.contentType,
      );

    if (req.query.filter)
      files = files.filter(
        (file: StockFile) =>
          req.query.filter!.toString() === file.type.mediaType,
      );
  } catch (err: unknown) {
    files = [];
    if (err !== "Invalid sig") throw err;
  }

  if (files.length > 0) {
    const insertDnStmt: Statement<
      [string, number, number, number | null],
      RunResult
    > = dimensions.prepare<[string, number, number, number | null], RunResult>(
      `INSERT INTO dimensions (filepath, width, height, duration) VALUES (?, ?, ?, ?)`,
    );

    (files as StockFile[]).forEach((file: StockFile) => {
      try {
        const filePath: string = `${fullPath}/${file.filename}`;

        if (fs.existsSync(filePath) && fs.lstatSync(filePath).isFile()) {
          const data: ProbeResult = probeSync(filePath);

          if (
            data.streams[0] &&
            data.streams[0].width &&
            data.streams[0].height
          )
            insertDnStmt.run(
              filePath,
              data.streams[0].width,
              data.streams[0].height,
              data.duration > 0 ? Math.floor(data.duration) : null,
            );
        }
      } catch (err: any) {
        if (
          err.code !== "SQLITE_CONSTRAINT_UNIQUE" &&
          err.code !== "SQLITE_CONSTRAINT_PRIMARYKEY"
        )
          throw err;
      }
    });
  } else {
    res.status(404).send("No files available").end();
    dimensions.close();
    return undefined;
  }

  dimensions.close();

  return { files: files as StockFile[], pages: pages };
}
