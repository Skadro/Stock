// External libs
import fs from "fs";
import path from "path";
import express, { Router, Request, Response } from "express";
import { PoolConnection } from "express-mysql-session/node_modules/mysql2";
import { QueryError, QueryResult, RowDataPacket } from "mysql2";
import Database, { Database as DatabaseType } from "better-sqlite3";

// Internal libs
import { config, server } from "../utils/Storage";
import {
  getUser,
  hashPassword,
  isInDevelopment,
  isValidUsername,
} from "../utils/Functions";
import { User } from "../utils/Structures";

/**
 * Signup router
 *
 * `/signup`: GET, SEARCH, POST
 */
const router: Router = express.Router({ caseSensitive: true });

router
  .route(`/signup`)
  .get((req: Request, res: Response) => {
    if (req.session.user) {
      res.redirect(`/user/${req.session.user.username}`);
      return;
    }

    if (!config.config.signupAllowed) {
      res.status(403).end();
      return;
    }

    res.render(
      "signup",
      {
        stylesheet: `/views/formsin.css`,
        favicon: `/views/favicon.ico`,
        script: `/views/signup.js`,
      },
      (err: Error | null | undefined, html: string) => {
        if (err) {
          if (isInDevelopment()) console.log(err);
          res.status(500).end();
          return;
        }

        if (html) res.status(200).send(html);
      },
    );
  })
  .search(express.json(), (req: Request, res: Response) => {
    if (req.session.user) {
      res.status(100).end();
      return;
    }

    if (!config.config.signupAllowed) {
      res.status(403).end();
      return;
    }

    if (req.body) {
      const {
        username,
        email,
        password,
      }: { username: any; email: any; password: any } = req.body;

      if (
        isValidUsername(username) &&
        email &&
        password &&
        typeof email === "string" &&
        typeof password === "string"
      )
        if (server.database)
          server.database.getConnection(
            (err: NodeJS.ErrnoException | null, connection: PoolConnection) => {
              if (server.database) {
                if (err) {
                  if (isInDevelopment()) console.log(err);
                  res.status(500).end();
                  server.database.releaseConnection(connection);
                  return;
                }

                connection.query(
                  "SELECT * FROM `users` WHERE `username`=? OR `email`=?",
                  [username, email],
                  (err2: QueryError | null, result: QueryResult) => {
                    if (err2) {
                      if (isInDevelopment()) console.log(err2);
                      res.status(500).end();
                      server.database!.releaseConnection(connection);
                      return;
                    }

                    server.database!.releaseConnection(connection);

                    let userExists: boolean = false;

                    if (Array.isArray(result)) {
                      if (result.length > 0) userExists = true;
                    } else if (result.fieldCount > 0) userExists = true;

                    if (userExists) res.status(200).send("found").end();
                    else res.status(200).send("notfound").end();
                  },
                );
              }
            },
          );
        else res.status(400).end();
    } else res.status(400).end();
  })
  .post(express.json(), (req: Request, res: Response) => {
    if (req.session.user) {
      res.status(100).end();
      return;
    }

    if (!config.config.signupAllowed) {
      res.status(403).end();
      return;
    }

    if (req.body) {
      const {
        username,
        email,
        password,
      }: { username: any; email: any; password: any } = req.body;

      if (
        isValidUsername(username) &&
        email &&
        password &&
        typeof email === "string" &&
        typeof password === "string"
      ) {
        const hashedPassword: string = hashPassword(password);

        if (server.database)
          server.database.getConnection(
            (err: NodeJS.ErrnoException | null, connection: PoolConnection) => {
              if (server.database) {
                if (err) {
                  if (isInDevelopment()) console.log(err);
                  res.status(500).end();
                  server.database.releaseConnection(connection);
                  return;
                }

                connection.query(
                  "INSERT INTO `users`(`username`, `email`, `password`) VALUES (?,?,?)",
                  [username, email, hashedPassword],
                  (err2: QueryError | null, _result: QueryResult) => {
                    if (err2) {
                      if (isInDevelopment()) console.log(err2);
                      res.status(500).end();
                      server.database!.releaseConnection(connection);
                      return;
                    }

                    connection.query(
                      "SELECT * FROM `users` WHERE `username`=? OR `email`=?",
                      [username, email],
                      (err3: QueryError | null, result: QueryResult) => {
                        if (err3) {
                          if (isInDevelopment()) console.log(err3);
                          res.status(500).end();
                          server.database!.releaseConnection(connection);
                          return;
                        }

                        server.database!.releaseConnection(connection);

                        if (Array.isArray(result)) {
                          const resultUser: RowDataPacket | undefined = (
                            result as RowDataPacket[]
                          )[0];

                          if (resultUser) {
                            const user: User | undefined = getUser(resultUser);

                            if (user) {
                              req.session.user = {
                                user_id: user.user_id,
                                username: username,
                                email: email,
                                display_name: null,
                                bio: null,
                                avatar_url: null,
                                admin: false,
                                creation_date: Date.now(),
                                last_active: Date.now(),
                                expire: Date.now() + 2419200000,
                              };

                              req.session.save((err4: any) => {
                                if (err4 && isInDevelopment())
                                  console.log(err4);
                              });

                              const userDir: string = path.resolve(
                                `./${config.config.server.rootDir}/${user.username}`,
                              );

                              if (!fs.existsSync(`${userDir}/stock`))
                                fs.mkdirSync(`${userDir}/stock`, {
                                  recursive: true,
                                });

                              const db: DatabaseType = new Database(
                                `${userDir}/dimensions.db`,
                              );

                              db.pragma("journal_mode = WAL");
                              db.exec(
                                `CREATE TABLE IF NOT EXISTS dimensions (filepath TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL, duration INTEGER NULL)`,
                              );

                              db.close();

                              res.status(200).end();
                            } else res.status(500).end();
                          } else res.status(500).end();
                        } else res.status(500).end();
                      },
                    );
                  },
                );
              }
            },
          );
      } else res.status(400).end();
    } else res.status(400).end();
  });

export default router;
