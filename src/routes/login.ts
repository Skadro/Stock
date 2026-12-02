// External libs
import express, { Router, Request, Response } from "express";
import { PoolConnection } from "express-mysql-session/node_modules/mysql2";
import { RowDataPacket, QueryResult, QueryError } from "mysql2";

// Internal libs
import { config, server } from "../utils/Storage";
import { getUser, hashPassword, isInDevelopment } from "../utils/Functions";
import { User } from "../utils/Structures";

/**
 * Login router
 *
 * `/login`: GET, POST
 */
const router: Router = express.Router({ caseSensitive: true });

router
  .route("/login")
  .get((req: Request, res: Response) => {
    if (req.session.user) {
      res.redirect(`/user/${req.session.user.username}`);
      return;
    }

    res.render(
      "login",
      {
        stylesheet: `/views/formsin.css`,
        favicon: `/views/favicon.ico`,
        script: `/views/login.js`,
        signupAllowed: config.config.signupAllowed,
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
  .post(express.json(), (req: Request, res: Response) => {
    if (req.body) {
      if (req.session.user) {
        res.status(100).end();
        return;
      }

      const {
        username_email,
        password,
      }: { username_email: any; password: any } = req.body;

      if (
        username_email &&
        password &&
        typeof username_email === "string" &&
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
                  [username_email, username_email],
                  (err2: QueryError | null, result: QueryResult) => {
                    if (err2) {
                      if (isInDevelopment()) console.log(err2);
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
                        const user: User | undefined = getUser(
                          resultUser,
                          true,
                        );

                        if (user)
                          if (user.password) {
                            const parts: string[] = user.password.split("/");
                            const salt: string | undefined = parts[1];

                            if (salt && parts.length === 2) {
                              const hashedSubmittedPassword: string =
                                hashPassword(password, salt);

                              if (hashedSubmittedPassword === user.password) {
                                req.session.user = {
                                  user_id: user.user_id,
                                  username: user.username,
                                  email: user.email,
                                  display_name:
                                    user.display_name &&
                                    typeof user.display_name === "string"
                                      ? user.display_name
                                      : null,
                                  bio:
                                    user.bio && typeof user.bio === "string"
                                      ? user.bio
                                      : null,
                                  avatar_url:
                                    user.avatar_url &&
                                    typeof user.avatar_url === "string"
                                      ? user.avatar_url
                                      : null,
                                  admin: user.admin,
                                  creation_date: user.creation_date,
                                  last_active: Date.now(),
                                  expire: Date.now() + 2419200000,
                                };

                                req.session.save((err3: any) => {
                                  if (err3 && isInDevelopment())
                                    console.log(err3);
                                });

                                res.status(200).send("found").end();
                              } else res.status(200).send("notfound").end();
                            } else res.status(500).end();
                          } else res.status(500).end();
                      } else res.status(200).send("notfound").end();
                    } else res.status(200).send("notfound").end();
                  },
                );
              }
            },
          );
        else res.status(400).end();
    } else res.status(400).end();
  });

export default router;
